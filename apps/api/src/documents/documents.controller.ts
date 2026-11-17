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
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  createDocumentSchema,
  type CreateDocumentBody,
  listDocumentsQuerySchema,
  type ListDocumentsQuery,
  updateDocumentSchema,
  type UpdateDocumentBody,
  UPLOAD_LIMITS,
  uploadDocumentFieldsSchema,
  type UploadDocumentFields,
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

  /**
   * multipart/form-data: `file` (PDF, TXT or Markdown, max 10 MB) plus optional
   * `title` and comma-separated `tags`. Held in memory only while extracting.
   */
  @Post('upload')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_LIMITS.maxBytes, files: 1 },
      // Browsers send UTF-8 filenames; busboy's default (latin1) would garble them.
      defParamCharset: 'utf8',
    }),
  )
  upload(
    @Auth() auth: AuthContext,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodValidationPipe(uploadDocumentFieldsSchema)) fields: UploadDocumentFields,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'file_required', message: 'Attach a file to upload.' });
    }
    return this.documents.createFromUpload(auth, file, fields);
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
