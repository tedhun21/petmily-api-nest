import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private readonly supabase: SupabaseClient;
  private readonly bucket: string;

  constructor() {
    const url = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET;

    if (!url || !secretKey || !this.bucket) {
      throw new Error(
        'SUPABASE_URL, SUPABASE_SECRET_KEY and SUPABASE_STORAGE_BUCKET are required',
      );
    }

    if (!/^https:\/\/[^/]+\.supabase\.co\/?$/.test(url)) {
      throw new Error('SUPABASE_URL must be https://<project-ref>.supabase.co');
    }

    this.supabase = createClient(url, secretKey);
  }

  async uploadFile(
    file: Express.Multer.File,
    folder = 'misc',
  ): Promise<string> {
    const safeFolder = folder.replace(/^\/+|\/+$/g, '');
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${safeFolder}/${randomUUID()}-${safeName}`;

    this.logger.log(`Supabase upload: bucket=${this.bucket}, path=${path}`);

    this.logger.log(
      `Upload started: folder=${folder}, filename=${file.originalname}, size=${file.size}`,
    );

    const { error } = await this.supabase.storage
      .from(this.bucket)
      .upload(path, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (error) {
      this.logger.error(`Upload failed: path=${path}`, error.message);
      throw new InternalServerErrorException(error.message);
    }

    const { data } = this.supabase.storage.from(this.bucket).getPublicUrl(path);

    this.logger.log(`Upload completed: path=${path}`);

    return data.publicUrl;
  }

  async deleteFile(file: { url: string }) {
    const parsedUrl = new URL(file.url);
    const pathPrefix = `/storage/v1/object/`;
    const objectPath = parsedUrl.pathname.split(pathPrefix)[1] ?? '';
    const pathParts = objectPath.split('/');

    // public URL: /object/public/{bucket}/{path}
    // signed URL: /object/sign/{bucket}/{path}
    const path = decodeURIComponent(pathParts.slice(2).join('/'));

    if (pathParts[1] !== this.bucket) {
      this.logger.warn(`Delete skipped: bucket mismatch in URL=${file.url}`);
      return false;
    }

    if (!path) {
      this.logger.warn(`Delete skipped: invalid storage URL=${file.url}`);
      return false;
    }

    this.logger.log(`Delete started: path=${path}`);

    const { error } = await this.supabase.storage
      .from(this.bucket)
      .remove([path]);

    if (error) {
      this.logger.error(`Delete failed: path=${path}`, error.message);
      throw new InternalServerErrorException(error.message);
    }

    this.logger.log(`Delete completed: path=${path}`);

    return true;
  }

  async deleteFiles(urls: string[]): Promise<string[]> {
    const results = await Promise.allSettled(
      urls.map((url) => this.deleteFile({ url })),
    );

    return results
      .map((result, index) =>
        result.status === 'rejected' ? urls[index] : null,
      )
      .filter((url): url is string => url !== null);
  }
}

// @Injectable()
// export class UploadService {
//   private readonly storage: any;
//   private readonly logger = new Logger(UploadService.name);

//   constructor() {
//     const firebaseConfig = {
//       apiKey: process.env.FIREBASE_API_KEY,
//       authDomain: `${process.env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
//       projectId: process.env.FIREBASE_PROJECT_ID,
//       storageBucket: `${process.env.FIREBASE_PROJECT_ID}.appspot.com`,
//       messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
//       appId: process.env.FIREBASE_APP_ID,
//       measurementId: process.env.FIREBASE_MEASUREMENT_ID,
//     };
//     // Firebase 앱과 Storage 초기화
//     const app = initializeApp(firebaseConfig);
//     this.storage = getStorage(app);
//   }
//   async uploadFile(file: Express.Multer.File) {
//     const filename = new Date().getTime() + '-' + file.originalname;
//     const storageRef = ref(this.storage, 'images/' + filename);

//     try {
//       // 파일 업로드
//       const snapshot = await uploadBytes(storageRef, file.buffer);

//       // 다운로드 URL 가져오기
//       const downloadURL = await getDownloadURL(snapshot.ref);

//       return downloadURL;
//     } catch (e) {
//       if (e instanceof HttpException) throw e;
//       throw new InternalServerErrorException(
//         e instanceof Error ? e.message : String(e),
//       );
//     }
//   }

//   async deleteFile(fileUrl: { url: string }) {
//     const { url } = fileUrl;

//     const storage = getStorage();

//     const imageRef = ref(storage, url);

//     try {
//       await deleteObject(imageRef);
//       return true;
//     } catch (e) {
//       if (e instanceof HttpException) throw e;
//       throw new InternalServerErrorException(
//         e instanceof Error ? e.message : String(e),
//       );
//     }
//   }
// }
