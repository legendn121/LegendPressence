# Legend Presence

Set your own Discord status ("Rich Presence") in a few clicks. Pick a profile like Minecraft, Poetry, Studying or Live on TikTok, and it shows on your Discord profile.

Made by Legend. Questions or bugs: LegendN121121@gmail.com, or open an issue here.

## Download

Grab **Legend Presence Setup.exe** from the [Releases](../../releases) page and run it. It installs just for you (no admin needed), adds shortcuts, and shows up in Windows Settings under Apps so you can remove it any time.

If you'd rather not install anything, download **Legend Presence.exe** from the same page and just double-click it.

## What it does

- **Profiles**: make as many statuses as you want. Pick Playing, Listening to, Watching or Competing in, write two lines, add pictures, buttons and a timer.
- **Buttons and clickable text**: add up to two buttons, and give your description, second line or big picture its own link.
- **Launcher detection**: when Prism Launcher, the Modrinth App or CurseForge is open, your status switches to it by itself and goes back to your old status when you close it.
- **Logo library**: about 175 real logos to pick from, like Fortnite, Rocket League, Call of Duty, Valorant, Minecraft, Spotify, YouTube, TikTok, Twitch and VS Code. They are public pictures, so they show on Discord without uploading anything.
- **Prism instances**: start an instance in Prism Launcher and your status shows its name, Minecraft version, mod loader and icon by itself.
- **Profile bar**: all your profiles sit in one row at the top, like a taskbar.
- **Timers**: show time since you started, today's time, or a countdown to a time you pick.
- **Party size**: show something like "(2 of 4)" after the second line.
- **Take turns**: switch between a few profiles on a timer, from every 20 seconds to every 30 minutes.
- **Share codes**: copy a profile as a short code and send it to a friend. Codes never include your Application ID.
- **Live preview**: see roughly how your status looks to other people before you turn it on. Click a button in the preview to test its link.
- Closing the window keeps your status on. Use "Stop and close the app" in Settings to turn it off.

## First-time setup

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications) and make a new application. Its name is what shows after "Playing".
2. Copy its Application ID into the app's Settings.
3. In Settings, press "Save the pictures to a folder", then upload those pictures under Rich Presence, then Art Assets. Keep their names. You can also just paste an https link to any picture.

The app only talks to the Discord app running on your PC. It never asks for your Discord token or password.

## Good to know

Discord hides your own buttons from you, so you will never see them on your own profile. Other people can see and click them.

## Privacy and terms

Your profiles stay on your PC, and the app sends nothing to me. See [PRIVACY.md](PRIVACY.md), [TERMS.md](TERMS.md) and [THIRD-PARTY.md](THIRD-PARTY.md). The same summary is in the app under Settings, About and privacy.

Legend Presence is not made by or affiliated with Discord. Using it means following [Discord's Terms of Service](https://discord.com/terms), which require you to be at least 13 (or older where your country says so).

## Get told about updates

On this page, click **Watch**, then **Custom**, tick **Releases** and press **Apply**. GitHub emails you when a new version comes out. To stop, do the same and pick **Participating and @mentions**.

## If Windows blocks it

Windows may show "Windows protected your PC" because the app is new and not signed. Click "More info", then "Run anyway". The full code is right here if you want to check it first.

## Themes

Six looks (Dark, Light, Black, Slate, Mocha and Forest) and eight accent colours. Find them in Settings.

## Build it yourself

Needs Go 1.24 or newer.

```
GOOS=windows GOARCH=amd64 go build -ldflags "-s -w -H windowsgui" -o "Legend Presence.exe" .
```

The installer lives in `setup/`. It embeds the built app, so build the app first. `setup/build_all.py` shows the full steps used for the releases.

## License

MIT. Free, with no ads and nothing to pay. The built-in pictures were made for this app. Launcher logos belong to their projects and are loaded from their official pages; they are only shown to point at those apps.
