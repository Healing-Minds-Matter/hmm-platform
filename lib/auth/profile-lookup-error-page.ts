// HMM-637: the plain page middleware.ts serves when the profile couldn't be
// read. No React here (middleware runs before any page).

import { NextResponse } from 'next/server'
import { PROFILE_LOOKUP_ERROR_MESSAGE, PROFILE_LOOKUP_ERROR_TITLE, TRY_AGAIN_LABEL } from '@/lib/auth/profile-lookup-error'

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/**
 * A small self-contained page for middleware. "Try again" reloads the same
 * address (path and query only, so it never points off-site).
 */
export function profileLookupErrorResponse(url: URL): NextResponse {
  const again = escapeHtml(`${url.pathname}${url.search}`)
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${PROFILE_LOOKUP_ERROR_TITLE} — HMM Platform</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f5f6f8;color:#1b2a4a;display:flex;min-height:100vh;align-items:flex-start;justify-content:center}
main{margin:64px 16px;max-width:520px;width:100%;background:#fff;border-radius:16px;padding:40px 32px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.08)}
h1{font-size:24px;margin:0}
p{font-size:14px;line-height:1.6;color:#4a5568;margin:12px 0 0}
a{display:inline-block;margin-top:24px;padding:10px 20px;border-radius:12px;background:#f5b335;color:#1b2a4a;font-weight:700;font-size:14px;text-decoration:none}
@media (prefers-color-scheme:dark){body{background:#0f172a;color:#e2e8f0}main{background:#1e293b}p{color:#cbd5e1}}
</style>
</head>
<body>
<main>
<h1>${PROFILE_LOOKUP_ERROR_TITLE}</h1>
<p>${PROFILE_LOOKUP_ERROR_MESSAGE}</p>
<a href="${again}">${TRY_AGAIN_LABEL}</a>
</main>
</body>
</html>`
  return new NextResponse(html, {
    status: 503,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  })
}
