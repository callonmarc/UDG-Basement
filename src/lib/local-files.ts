import path from "node:path";

export const LOCAL_UPLOAD_DIR = path.join(process.cwd(), ".uploads");

export function safeUploadName(name: string): string | null {
  if (!/^(video|audio|image)-[0-9a-f-]+\.[a-z0-9]{1,8}$/i.test(name)) return null;
  return name;
}
