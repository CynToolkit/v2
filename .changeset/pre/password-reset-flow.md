---
"@pipelab/core-node": patch
"@pipelab/shared": patch
"@pipelab/ui": patch
"@pipelab/website": patch
---

Password reset now works from Desktop: the emailed link opens the Editor's account page to choose a new password. New passwords chosen through a reset must meet the same strength rules as registration, and the "symbol" rule no longer accepts digits. Recovery and verification links opened in the browser app no longer fail with "link unavailable" after the Supabase client update. The marketing website no longer has any sign-in, verification or reset pages.
