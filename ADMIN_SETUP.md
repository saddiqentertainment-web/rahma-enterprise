# Customer administration

The public GitHub Pages dashboard at admin.html uses Firebase Authentication and Cloud Firestore. It displays only customer profiles stored in Firestore. Existing accounts create a profile the next time they sign in through account.html. Accounts that never return need a trusted Admin SDK backfill to appear.

1. Create or select the Rahma Enterprise Firebase project and register a web app. Enable the desired sign-in providers and authorize saddiqentertainment-web.github.io.
2. Enable Cloud Firestore. Review and deploy firestore.rules to the correct project. If the project already has other rules, merge only the customerProfiles match and named helper functions after checking for overlapping grants.
3. Update account-config.json with the Firebase web configuration and set customerProfilesEnabled to true. Never commit service account credentials.
4. Locate the owner's verified Firebase user UID. From a trusted environment with the Firebase Admin SDK initialized, give only that UID the admin custom claim. Preserve any other existing claims:
   ```js
   const owner = await auth.getUser(ownerUid);
   await auth.setCustomUserClaims(owner.uid, {...owner.customClaims, admin: true});
   ```
5. Verify that a guest and regular customer cannot list any profiles and that a signed-in administrator can. Verify that customers can maintain only their own profile and cannot modify roles or creation timestamps.

Passwords and SMS codes are never written to the profile collection.
