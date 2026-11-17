import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { isAiError } from '@kb/ai';
import {
  chatRequestSchema,
  type ChatRequest,
  type ChatStreamEvent,
  pinConversationSchema,
  type PinConversationBody,
  renameConversationSchema,
  type RenameConversationBody,
} from '@kb/shared';
import { type Response } from 'express';
import { Auth, type AuthContext } from '../auth/auth';
import { aiErrorResponse } from '../common/http-exception.filter';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ChatService } from './chat.service';
import { ConversationsService } from './conversations.service';

/** Each chat turn costs an embedding call and an LLM call, so it gets a tighter per-user limit. */
const CHAT_REQUESTS_PER_MINUTE = 20;

@Controller()
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly conversations: ConversationsService,
  ) {}

  /**
   * Streams the answer as Server-Sent Events (see `ChatStreamEvent`).
   * POST + fetch streaming rather than EventSource: EventSource can't send a
   * body or an Authorization header.
   */
  @Post('chat')
  @Throttle({ default: { limit: CHAT_REQUESTS_PER_MINUTE, ttl: 60_000 } })
  async send(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(chatRequestSchema)) body: ChatRequest,
    @Res() res: Response,
  ): Promise<void> {
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) abort.abort();
    });

    // Errors here propagate to the exception filter as normal JSON responses.
    const turn = await this.chat.prepare(auth, body, abort.signal);

    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    const send = (event: ChatStreamEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`);
    try {
      for await (const event of this.chat.stream(auth, turn, abort.signal)) send(event);
    } catch (error) {
      const { body: errorBody } = isAiError(error)
        ? aiErrorResponse(error, turn.keySource)
        : { body: { error: { code: 'internal_error', message: 'Something went wrong' } } };
      send({ type: 'error', ...errorBody.error });
    } finally {
      res.end();
    }
  }

  @Get('conversations')
  list(@Auth() auth: AuthContext) {
    return this.conversations.list(auth);
  }

  @Get('conversations/:id')
  get(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.get(auth, id);
  }

  @Patch('conversations/:id')
  rename(
    @Auth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(renameConversationSchema)) body: RenameConversationBody,
  ) {
    return this.conversations.rename(auth, id, body.title);
  }

  @Patch('conversations/:id/pin')
  pin(
    @Auth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(pinConversationSchema)) body: PinConversationBody,
  ) {
    return this.conversations.setPinned(auth, id, body.pinned);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  remove(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.remove(auth, id);
  }
}
