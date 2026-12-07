import "server-only";
import mammoth from "mammoth";

export const ACCEPTED_EXTENSIONS = [".txt", ".vtt", ".docx", ".md"] as const;

/** Turns an uploaded transcript file into plain text. Runs on the server only. */
export async function fileToText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx")) {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { value } = await mammoth.extractRawText({ buffer });
    return value;
  }
  if (ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return file.text();
  }
  throw new Error(`Unsupported file type: ${file.name}. Use .txt, .vtt or .docx.`);
}
