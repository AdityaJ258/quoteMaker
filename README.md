# Quote Maker

Offline quotation and invoice app for any business.

## Try it on a computer
Unzip, then open `app/src/main/assets/index.html` in Chrome.

## Get the APK (free, no Android Studio)
1. Create a free account on github.com and a new **private** repository.
2. Choose **uploading an existing file**, drag in everything inside the `QuoteMaker` folder, and commit.
3. Open the **Actions** tab, then **Build APK**. If it is not listed, the hidden `.github` folder did not
   upload: use **Add file > Create new file**, name it `.github/workflows/build.yml`, and paste that file's contents.
4. When the run turns green, open it and download **QuoteMaker-apk**.
5. Unzip on your phone, tap `app-debug.apk`, and allow installing from this source.

With Android Studio instead: open the folder, wait for sync, press Run.

## Check on your phone
- Save business details and a logo
- Make a quotation, then Share PDF to WhatsApp
- Save PDF, then open it from the Files app
- Save backup, then Restore backup
- Close the app fully and reopen: documents are still there
- The Back button goes back one screen; the keyboard does not cover fields

## Before Google Play
- Change `applicationId` in `app/build.gradle`.
- Create your own private signing key and build a release bundle. `test.keystore` is for testing only.
- Add Google Play Billing if you want to charge. This version has no payments.
