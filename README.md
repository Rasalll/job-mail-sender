<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/2f4a0a4d-da4b-4672-a046-7c6749f808e5

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set `GEMINI_API_KEY` in `.env` or `.env.local`, then restart the server after changing it
3. Run the app:
   `npm run dev`

## Backend email sending

The app sends real emails from the Express backend using SMTP. Add these values to `.env`:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_character_gmail_app_password
SMTP_FROM="Your Name <your_email@gmail.com>"
```

For Gmail, enable 2-Step Verification and create an App Password. Use that App Password as `SMTP_PASS`, not your normal Gmail password.
