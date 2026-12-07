"use client";

import { useState } from "react";

/**
 * Imports a Google Meet transcript from Google Drive with the Google Picker.
 * Scope is drive.file: the app can only open the files the user picks, nothing else in their Drive.
 * Everything runs in the browser with a short-lived token; no Google credentials are stored.
 */

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const GOOGLE_DOC = "application/vnd.google-apps.document";

interface PickedDoc {
  id: string;
  name: string;
  mimeType: string;
}

interface PickerResponse {
  action: string;
  docs?: PickedDoc[];
}

interface PickerBuilder {
  setAppId(id: string): PickerBuilder;
  setOAuthToken(token: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  addView(view: unknown): PickerBuilder;
  setTitle(title: string): PickerBuilder;
  setCallback(cb: (data: PickerResponse) => void): PickerBuilder;
  build(): { setVisible(visible: boolean): void };
}

interface GoogleGlobal {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: { access_token?: string; error?: string }) => void;
      }): { requestAccessToken(options?: { prompt?: string }): void };
    };
  };
  picker: {
    PickerBuilder: new () => PickerBuilder;
    DocsView: new (viewId?: string) => { setMimeTypes(types: string): unknown; setMode(mode: string): unknown };
    ViewId: { DOCS: string };
    DocsViewMode: { LIST: string };
    Action: { PICKED: string; CANCEL: string };
  };
}

declare global {
  interface Window {
    google?: GoogleGlobal;
    gapi?: { load(api: string, cb: () => void): void };
  }
}

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  if (!scripts.has(src)) {
    scripts.set(
      src,
      new Promise((resolve, reject) => {
        const el = document.createElement("script");
        el.src = src;
        el.async = true;
        el.onload = () => resolve();
        el.onerror = () => reject(new Error(`Could not load ${src}`));
        document.head.appendChild(el);
      }),
    );
  }
  return scripts.get(src)!;
}

async function loadGoogle(): Promise<GoogleGlobal> {
  await Promise.all([loadScript("https://accounts.google.com/gsi/client"), loadScript("https://apis.google.com/js/api.js")]);
  await new Promise<void>((resolve) => window.gapi!.load("picker", resolve));
  return window.google!;
}

export type DriveDoc = { name: string; text: string } | { name: string; file: File };

export function DriveImportButton({
  configured,
  disabled,
  onPicked,
  onError,
}: {
  configured: boolean;
  disabled: boolean;
  onPicked: (doc: DriveDoc) => void;
  onError: (message: string) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);

  if (!configured) {
    return (
      <div className="rounded-lg border border-dashed border-line px-6 py-10 text-center text-sm text-muted">
        <p className="font-medium text-foreground">Google Drive is not connected yet.</p>
        <p className="mt-1">
          Add the three <code className="font-mono">NEXT_PUBLIC_GOOGLE_*</code> values to <code className="font-mono">.env.local</code>.
          The README explains how to create them.
        </p>
      </div>
    );
  }

  async function download(token: string, doc: PickedDoc) {
    const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}`;
    const url = doc.mimeType === GOOGLE_DOC ? `${base}/export?mimeType=text/plain` : `${base}?alt=media`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Google Drive returned ${res.status} for “${doc.name}”.`);
    if (doc.mimeType === GOOGLE_DOC) return onPicked({ name: doc.name, text: await res.text() });
    const blob = await res.blob();
    onPicked({ name: doc.name, file: new File([blob], doc.name, { type: doc.mimeType }) });
  }

  async function open() {
    setStatus("Connecting to Google…");
    try {
      const google = await loadGoogle();
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
        scope: SCOPE,
        callback: (response) => {
          if (!response.access_token) {
            setStatus(null);
            onError(response.error ? `Google sign-in failed: ${response.error}` : "Google sign-in was cancelled.");
            return;
          }
          const token = response.access_token;
          const view = new google.picker.DocsView(google.picker.ViewId.DOCS);
          view.setMimeTypes(
            [GOOGLE_DOC, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain", "text/vtt"].join(","),
          );
          view.setMode(google.picker.DocsViewMode.LIST);
          new google.picker.PickerBuilder()
            .setAppId(process.env.NEXT_PUBLIC_GOOGLE_APP_ID!)
            .setOAuthToken(token)
            .setDeveloperKey(process.env.NEXT_PUBLIC_GOOGLE_API_KEY!)
            .setTitle("Choose a meeting transcript")
            .addView(view)
            .setCallback((data) => {
              if (data.action === google.picker.Action.PICKED && data.docs?.[0]) {
                setStatus("Importing transcript…");
                download(token, data.docs[0]).catch((e: Error) => {
                  setStatus(null);
                  onError(e.message);
                });
              } else if (data.action === google.picker.Action.CANCEL) {
                setStatus(null);
              }
            })
            .build()
            .setVisible(true);
          setStatus(null);
        },
      });
      tokenClient.requestAccessToken({ prompt: "" });
    } catch (e) {
      setStatus(null);
      onError(e instanceof Error ? e.message : "Could not open Google Drive.");
    }
  }

  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line px-6 py-10 text-center">
      <p className="font-medium">Pick a Google Meet transcript from your Drive</p>
      <p className="mt-1 max-w-md text-sm text-muted">
        Meet saves transcripts as Google Docs in the “Meet Recordings” folder. The app can only open the file you pick.
      </p>
      <button
        onClick={open}
        disabled={disabled || status !== null}
        className="mt-5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        {status ?? "Choose from Google Drive"}
      </button>
    </div>
  );
}
