import imageCompression from "browser-image-compression";

export type CloudinaryMediaType = "image" | "video";

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  mediaType: CloudinaryMediaType;
  width?: number;
  height?: number;
}

export interface UploadToCloudinaryOptions {
  folder?: string;
  onProgress?: (percent: number) => void;
}

/**
 * Compresses images client-side (max 1920px, WebP) and uploads images or videos
 * directly from the browser to Cloudinary using an unsigned upload preset.
 */
export async function uploadToCloudinary(
  file: File,
  options: UploadToCloudinaryOptions = {},
): Promise<CloudinaryUploadResult> {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim();

  if (!cloudName || !uploadPreset) {
    throw new Error(
      "Missing NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME or NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET",
    );
  }

  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");

  if (!isVideo && !isImage) {
    throw new Error("Unsupported file type. Please upload an image or video.");
  }

  let fileToUpload: File = file;

  if (isImage) {
    options.onProgress?.(5);
    fileToUpload = await imageCompression(file, {
      maxSizeMB: 1.5,
      maxWidthOrHeight: 1920,
      useWebWorker: true,
      fileType: "image/webp",
      initialQuality: 0.85,
    });
    options.onProgress?.(20);
  }

  const formData = new FormData();
  formData.append("file", fileToUpload);
  formData.append("upload_preset", uploadPreset);
  if (options.folder) {
    formData.append("folder", options.folder);
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;

  const responseData = await new Promise<{
    secure_url: string;
    public_id: string;
    resource_type?: string;
    width?: number;
    height?: number;
  }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint);

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const base = isImage ? 20 : 0;
      const span = 100 - base;
      const pct = Math.min(
        99,
        Math.round(base + (event.loaded / event.total) * span),
      );
      options.onProgress?.(pct);
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          public_id?: string;
          resource_type?: string;
          width?: number;
          height?: number;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url) {
          options.onProgress?.(100);
          resolve({
            secure_url: parsed.secure_url,
            public_id: parsed.public_id ?? "",
            resource_type: parsed.resource_type,
            width: parsed.width,
            height: parsed.height,
          });
        } else {
          reject(
            new Error(
              parsed.error?.message ||
                `Cloudinary upload failed (${xhr.status})`,
            ),
          );
        }
      } catch {
        reject(new Error(`Cloudinary upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () =>
      reject(new Error("Network error during Cloudinary upload"));
    xhr.send(formData);
  });

  return {
    secureUrl: responseData.secure_url,
    publicId: responseData.public_id,
    mediaType:
      responseData.resource_type === "video" || isVideo ? "video" : "image",
    width: responseData.width,
    height: responseData.height,
  };
}

/**
 * Injects `f_auto,q_auto,w_<width>,c_limit` right after `/upload/` on Cloudinary
 * URLs so images automatically serve as WebP/AVIF and videos as lightweight WebM/MP4.
 * Non-Cloudinary URLs (such as local fallback assets) are returned unchanged.
 */
export function getOptimizedMediaUrl(
  url: string,
  type: CloudinaryMediaType = "image",
  width = 1200,
): string {
  if (!url) return url;
  const marker = "/upload/";
  const idx = url.indexOf(marker);
  if (idx === -1 || !url.includes("res.cloudinary.com")) {
    return url;
  }

  const prefix = url.slice(0, idx + marker.length);
  const rest = url.slice(idx + marker.length);

  // Avoid double-injecting if already transformed
  if (rest.startsWith("f_auto,q_auto")) {
    return url;
  }

  const safeWidth = Math.max(100, Math.round(width));
  const transform =
    type === "video"
      ? `f_auto,q_auto,w_${safeWidth},c_limit`
      : `f_auto,q_auto,w_${safeWidth},c_limit`;

  return `${prefix}${transform}/${rest}`;
}

/**
 * Derives a lightweight WebP poster frame from a Cloudinary video URL.
 */
export function getCloudinaryVideoPoster(url: string, width = 960): string {
  if (
    !url ||
    !url.includes("res.cloudinary.com") ||
    !url.includes("/upload/")
  ) {
    return "";
  }
  const optimized = getOptimizedMediaUrl(url, "image", width);
  return optimized.replace(/\.(mp4|webm|mov|m4v)(\?.*)?$/i, ".webp");
}
