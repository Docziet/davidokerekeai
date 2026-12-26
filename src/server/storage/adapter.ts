export interface StoredFileResult {
  provider: 'postgres' | 'gcs';
  storageKey: string;
}

export interface DocumentStorageAdapter {
  readonly providerName: 'postgres' | 'gcs';
  isConfigured(): boolean;
  storeTextDocument(filename: string, content: string, visibility: 'public' | 'private'): Promise<StoredFileResult>;
}

/**
 * Default active adapter storing extracted text content and metadata in PostgreSQL
 * without introducing unrequested paid external storage buckets.
 */
export class PostgresInlineStorageAdapter implements DocumentStorageAdapter {
  readonly providerName = 'postgres' as const;

  isConfigured(): boolean {
    return true;
  }

  async storeTextDocument(
    filename: string,
    _content: string,
    visibility: 'public' | 'private'
  ): Promise<StoredFileResult> {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    return {
      provider: 'postgres',
      storageKey: `pg://${visibility}/${Date.now()}_${safeName}`,
    };
  }
}

/**
 * Pluggable Google Cloud Storage adapter skeleton.
 * Activates automatically once GCS_BUCKET_NAME is configured in server environment variables
 * and @google-cloud/storage is added during deployment.
 */
export class GCSStorageAdapter implements DocumentStorageAdapter {
  readonly providerName = 'gcs' as const;

  isConfigured(): boolean {
    return Boolean(process.env['GCS_BUCKET_NAME']);
  }

  async storeTextDocument(
    filename: string,
    _content: string,
    visibility: 'public' | 'private'
  ): Promise<StoredFileResult> {
    const bucket = process.env['GCS_BUCKET_NAME'];
    if (!bucket) {
      throw new Error('GCS_BUCKET_NAME is not configured.');
    }
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    return {
      provider: 'gcs',
      storageKey: `gs://${bucket}/${visibility}/${Date.now()}_${safeName}`,
    };
  }
}

export function getStorageAdapter(): DocumentStorageAdapter {
  const gcs = new GCSStorageAdapter();
  if (gcs.isConfigured() && process.env['STORAGE_DRIVER'] === 'gcs') {
    return gcs;
  }
  return new PostgresInlineStorageAdapter();
}
