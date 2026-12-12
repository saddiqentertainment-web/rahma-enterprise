# Customer administration

The public GitHub Pages dashboard at admin.html uses Firebase Authentication and Cloud Firestore. It displays only customer profiles stored in Firestore. Existing accounts create a profile the next time they sign in through account.html. Accounts that never return need a trusted Admin SDK backfill to appear.

1. Create or select the Rahma Enterprise Firebase project and register a web app. Enable Email/Password sign-in and any desired Google or phone providers. Authorize saddiqentertainment-web.github.io. Under Authentication settings, require a numeric character, a lowercase letter and minimum length 6 for new passwords; encourage 8 or more characters.
2. Enable Cloud Firestore. Review and deploy firestore.rules to the correct project. If the project already has other rules, merge only the customerProfiles match and named helper functions after checking for overlapping grants.
3. Update account-config.json with the Firebase web configuration and set customerProfilesEnabled and communityEnabled to true after the corresponding rules have been deployed and verified. Never commit service account credentials.
4. Locate the owner's confirmed Firebase user UID. The Firebase project owner can create a document at adminRoles/{uid} from the Firestore console, using that exact user UID as the document ID. This collection cannot be written from the website. Alternatively, from a trusted environment with the Firebase Admin SDK initialized, give only that UID the admin custom claim. Preserve any other existing claims:
   ```js
   const owner = await auth.getUser(ownerUid);
   await auth.setCustomUserClaims(owner.uid, {...owner.customClaims, admin: true});
   ```
5. Verify that a guest and regular customer cannot list any profiles and that a signed-in administrator can. Verify that customers can maintain only their own profile and cannot modify roles or creation timestamps.

Passwords and SMS codes are never written to the profile collection.

## Community

The community stores only the chosen display name, handle, avatar and update timestamp in communityProfiles. Customer emails and phone numbers remain in customerProfiles. Posts, comments and likes are available only to authenticated members. Authors and admins can remove post/comment text. Admins are assigned through trusted Firebase custom claims, never through a browser form.

Before enabling communityEnabled, use the Firebase rules simulator or emulator to verify: unauthenticated reads are denied; a user can write only their own public and private profile; an ordinary member cannot list private customer profiles or edit other members' posts; an administrator can read customer profiles and remove inappropriate posts or comments; membership actions are denied if the parent post is removed. Test the actual account creation, public profile, photo, post, like, comment and sharing flows with separate member and admin accounts.
