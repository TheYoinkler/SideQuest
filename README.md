# SideQuest prototype

SideQuest is a mission-based platform: schools, libraries, clubs, businesses and parents post real-world
missions ("quests"), and young people complete them on their phones for XP, badges and real rewards.

This prototype has three parts that all run the same engine:

| Part | What it is | Who uses it |
| --- | --- | --- |
| **SideQuest Hub** (Windows app) | Runs the hub server and the admin console: create missions, approve photo proof, redeem vouchers, see live stats, Live Wall | A host (school, library, business) |
| **SideQuest app** (Android APK) | The student app: quests, quizzes, step counter, QR check-in, photo proof, rewards wallet, team quest | Young people |
| **Web demo** | Both of the above side by side in one browser page | Anyone, for a quick look |

The hub and the phones talk over the local Wi-Fi network. Nothing goes to the internet.

## 1. Start the hub (Windows)

1. Unzip `SideQuest-Hub-win-x64.zip` (right-click → Extract All). Don't run it from inside the zip.
2. Open the folder and double-click **SideQuest Hub.exe**.
   - "Windows protected your PC": the prototype isn't code-signed. Click **More info → Run anyway**.
   - Windows Firewall asks about network access: tick **Private networks** and click **Allow**.
     (If your Wi-Fi is set to "Public", tick that too, or the phones can't reach the hub.)
3. The admin console opens with the fictional town of Northvale, 26 simulated students and their activity.
   **Settings → Reset demo data** starts it fresh. **File → Open data folder** shows where data is kept.

## 2. Connect a phone

The phone must be on the **same Wi-Fi** as the hub computer.

- **With the SideQuest app:** open it → *Let's go* → **Scan the hub code** and point it at the QR code under
  **Connect a phone** in the console. Or use **Find hubs on this Wi-Fi**, or **Type the address**
  (shown in the console, e.g. `192.168.1.20:5050`).
- **Without the app:** scan the same QR code with the phone's normal camera. The app opens in the browser.
  (Browsers only allow the camera on secure sites, so there you type check-in codes and pick photos from the gallery.)
- **No phone at hand:** in the console, *Connect a phone → Preview the phone app on this computer*.

**School or university Wi-Fi** often blocks devices from talking to each other. Then turn on the phone's
**mobile hotspot**, connect the laptop to it, and connect as above.

## 3. A 3-minute demo

1. Phone: join the hub and make a profile.
2. Hub: **New mission** → fill it in → publish. It pops up on the phone at once.
3. Phone: do the *Down the Rabbit Hole* quiz → XP, a badge and a voucher.
4. Phone: send photo proof for a photo mission. Hub: **Approvals → Approve**. The phone celebrates.
5. Hub: **Rewards → Redeem** and type the voucher code from the phone's Wallet. It flips to *Redeemed* on the phone.

Also try the **Live Wall** (good on a projector), the **Team quest** (the whole town walking 500 km together)
and the step missions (on the APK the phone's own step counter counts).

## 4. Build the Android app (APK)

The Android project is in `android/`. It is a small Java shell around the student app
(`android/app/src/main/assets/www`), with notifications, the step counter, the camera for QR codes and
photo proof, and Wi-Fi hub discovery. Two ways to build it:

**A. On GitHub (no installs).** Create a repository, upload this whole folder, and open the **Actions** tab.
The *Build SideQuest* workflow builds the APK; download **SideQuest-apk** from the finished run.

**B. With Android Studio.** File → Open → choose the `android` folder and let it sync. Then
Build → Build App Bundle(s) / APK(s) → **Build APK(s)**. Or connect the phone with USB debugging on and press ▶ Run.

To install the APK, copy it to the phone and open it (allow "install unknown apps" for the file manager or browser).

## For developers

```
npm ci
npm run build           # web apps → dist/web, hub server → dist/hub
npm run hub             # hub on http://localhost:5050 (admin at /admin/, phone app at /app/)
npm test                # engine tests
npm run e2e             # full phone walkthrough against a running hub (port 5080 by default)
npm run android:assets  # copy the phone app into the Android project
npm run desktop:pack    # Windows app → release/SideQuest-Hub-win-x64.zip
npm run build:duo       # web demo → dist/duo
```

| Folder | Contents |
| --- | --- |
| `src/core` | The engine: missions, verification, XP, badges, rewards, vouchers, consent, simulator |
| `src/hub` | Hub server (HTTP + live updates over server-sent events) |
| `src/admin` | Admin console (Preact) |
| `src/app` | Student app (Preact), runs in the APK, in a browser, or offline |
| `src/duo` | Web demo: an in-page hub plus both apps side by side |
| `desktop` | Windows app (Electron) |
| `android` | Android app project |

All names, hosts, rewards and students in the demo data are made up.
