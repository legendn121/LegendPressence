# Legend Presence

Set your own Discord status ("Rich Presence") in a few clicks. Pick a profile like Minecraft, Poetry, Studying or Live on TikTok, and it shows on your Discord profile.

Made by Legend (LegendN121121@gmail.com).

## Download

Grab **Legend Presence Setup.exe** from the [Releases](../../releases) page and run it. It installs just for you (no admin needed), adds shortcuts, and shows up in Windows Settings under Apps so you can remove it any time.

If you'd rather not install anything, download **Legend Presence.exe** from the same page and just double-click it.

## What it does

- **Profiles**: make as many statuses as you want. Pick Playing, Listening to, Watching or Competing in, write two lines, add pictures, buttons and a timer.
- **Buttons and clickable text**: add up to two buttons, and give your description, second line or big picture its own link.
- **Launcher detection**: when Prism Launcher, the Modrinth App or CurseForge is open, your status switches to it by itself and goes back to your old status when you close it.
- **Live preview**: see roughly how your status looks to other people before you turn it on. Click a button in the preview to test its link.
- Closing the window keeps your status on. Use "Stop and close the app" in Settings to turn it off.

## First-time setup

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications) and make a new application. Its name is what shows after "Playing".
2. Copy its Application ID into the app's Settings.
3. In Settings, press "Save the pictures to a folder", then upload those pictures under Rich Presence, then Art Assets. Keep their names. You can also just paste an https link to any picture.

The app only talks to the Discord app running on your PC. It never asks for your Discord token or password.

## Good to know

Discord hides your own buttons from you, so you will never see them on your own profile. Other people can see and click them.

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

MIT. Launcher logos belong to their projects and are loaded from their official pages.
