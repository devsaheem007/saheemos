import { v2 as cloudinary } from 'cloudinary';
import { Readable } from 'node:stream';
import { env } from '../config/env.js';

let configured = false;

function configure() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary storage is not configured');
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configured = true;
  }
}

export async function uploadPrivateFile(buffer, filename) {
  configure();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      resource_type: 'raw',
      type: 'authenticated',
      public_id: `saheemos/${filename}`,
      overwrite: false,
      unique_filename: false,
    }, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });

    Readable.from(buffer).pipe(stream);
  });
}

export async function downloadPrivateFile(filename) {
  configure();

  const url = cloudinary.utils.private_download_url(
    `saheemos/${filename}`,
    null,
    {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
    },
  );

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Cloudinary download failed (${response.status})`);
  }

  return Buffer.from(await response.arrayBuffer());
}
