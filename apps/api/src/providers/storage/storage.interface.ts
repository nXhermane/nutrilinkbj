export interface PutFileOptions {
  key: string;
  body: Uint8Array;
  contentType: string;
  checksumSha256Hex?: string;
}

export interface FileMetadata {
  sizeBytes: number;
  contentType: string;
  checksumSha256?: string;
}

export interface FileStreamResult extends FileMetadata {
  stream: ReadableStream<Uint8Array>;
}

export interface FileStore {
  putFile(options: PutFileOptions): Promise<FileMetadata>;
  getFileStream(key: string): Promise<FileStreamResult | null>;
  getFileMetadata(key: string): Promise<FileMetadata | null>;
  deleteFile(key: string): Promise<void>;
}
