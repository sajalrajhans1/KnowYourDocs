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
  Query,
} from '@nestjs/common';
import {
  createDocumentSchema,
  type CreateDocumentBody,
  listDocumentsQuerySchema,
  type ListDocumentsQuery,
  updateDocumentSchema,
  type UpdateDocumentBody,
} from '@kb/shared';
import { Auth, type AuthContext } from '../auth/auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(
    @Auth() auth: AuthContext,
    @Query(new ZodValidationPipe(listDocumentsQuerySchema)) query: ListDocumentsQuery,
  ) {
    return this.documents.list(auth, query);
  }

  @Post()
  create(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(createDocumentSchema)) body: CreateDocumentBody,
  ) {
    return this.documents.create(auth, body);
  }

  /** Re-embed every failed or outdated document (e.g. after switching embedding model). */
  @Post('reindex')
  reindexAll(@Auth() auth: AuthContext) {
    return this.documents.reindex(auth);
  }

  @Get(':id')
  get(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.get(auth, id);
  }

  @Patch(':id')
  update(
    @Auth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateDocumentSchema)) body: UpdateDocumentBody,
  ) {
    return this.documents.update(auth, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.remove(auth, id);
  }

  @Post(':id/reindex')
  reindex(@Auth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.reindex(auth, id);
  }
}
