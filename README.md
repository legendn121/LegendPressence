# Legend Presence

Sets a custom Discord status (Rich Presence) from a normal Windows app. You make profiles, like Minecraft, Studying or Live on TikTok, and switch between them.

[Download the latest release](../../releases/latest). `Legend Presence Setup.exe` installs it for your account, without admin rights. `Legend Presence.exe` is the same app without an installer.

Windows may say "Windows protected your PC" the first time, because the program isn't signed. Click "More info", then "Run anyway".

## What's in it

- Two lines of text, a big picture, a small badge, two buttons, a timer and a party size for each profile
- About 175 logos and 68 animated pictures that work without uploading, or your own https link or GIF
- Profiles that switch on by themselves when a program opens
- Prism Launcher: shows the instance, its version, mod loader and icon, and the server you're on if you turn that on
- Taking turns between profiles on a timer
- Share codes, to send a profile to a friend
- A tray icon, so it keeps going with the window closed
- English, العربية, Español, Français, Português, Deutsch and Türkçe

## Setting it up

Discord only shows statuses for registered apps, so you need your own. It's free and you do it once. The app walks you through it:

1. Make an application at [discord.com/developers/applications](https://discord.com/developers/applications). Its name is what people see after "Playing".
2. Copy its Application ID into Legend Presence.

The Discord desktop app has to be running. Legend Presence talks to it directly and never needs your password or token.

You won't see your own buttons on your profile. Discord hides them from you, but everyone else can click them.

The nine pictures drawn for this app (poetry, studying and so on) have to be uploaded to your application first. Settings has the steps.

## Building

Go 1.24 or newer:

```
GOOS=windows GOARCH=amd64 go build -ldflags "-s -w -H windowsgui" -o "Legend Presence.exe" .
```

`python3 setup/build.py` builds the app and its installer into `dist/`. It also needs LLVM for the icon and version info.

Translations are in `ui/locales`, one file per language with the same ids as `en.js`. Fixes are welcome.

MIT License. See also the [privacy policy](PRIVACY.md), the [terms](TERMS.md) and the [third-party list](THIRD-PARTY.md).

Not made by or affiliated with Discord. Logos belong to their owners.

Questions or bugs: open an issue, or LegendN121121@gmail.com.
