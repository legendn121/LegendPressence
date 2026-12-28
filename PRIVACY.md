# Privacy policy for Legend Presence

Last updated: December 28, 2026

Legend Presence is a free Windows app made by Legend, one person, not a company. Short version: your profiles stay on your PC, and the app sends nothing to me.

## What the app saves

- **Your profiles and settings**, including the Discord Application ID you type in. Saved in `%AppData%\DiscordStatusApp\profiles.json`, with a copy of the save before it next to it in case that file gets damaged.
- **Window data** used by the built-in Microsoft Edge WebView2 window. Saved in `%LocalAppData%\DiscordStatusApp`.

You can delete these whenever you want. The uninstaller also asks if you want them deleted.

## What goes to Discord

The app talks only to the Discord app running on your own PC. When you press Show on Discord, it sends that profile's text, picture names or links, buttons, timer and party size to Discord, and Discord shows it on your profile. What happens to it after that is covered by [Discord's privacy policy](https://discord.com/privacy).

The app never asks for your Discord password or token, and it can't read your messages, servers or friends. When it connects, Discord tells it your username so the app can show it in the preview. That is not saved.

## Launcher and Prism instance detection

To switch your status when Prism Launcher, the Modrinth App or CurseForge is open, the app checks the names of running programs on your PC every few seconds.

While Prism Launcher and Minecraft are running, it also reads the instance's name, icon name, Minecraft version and mod loader from Prism's own files in `%AppData%\PrismLauncher`. It never reads your Prism accounts file. Only what you put in your status, like the instance name, goes to Discord.

If you turn on **Show which server I'm on** or **Add a button with the server address** (both are off until you turn them on), the app also reads the server address from that instance's `latest.log`, and that address becomes part of your public status. IP addresses, names on your own network and common home server names (like No-IP or DuckDNS) are shown as "a server" instead. The button links to a page on mcsrvstat.us, which someone visits only if they click it.

If the instance was made from a Modrinth modpack, the app asks Modrinth's public API (api.modrinth.com) for that modpack's icon link, once. Modrinth sees your IP address and the modpack's name, nothing else.

## In the tray

When you close the window, the app can keep running next to the clock so your status keeps switching by itself. You can turn that off in Settings, and Quit in the tray menu stops it.

## When the app goes online

There are no accounts, ads, analytics or tracking. The app opens links in your browser only when you click them.

The logo library and the preview load pictures straight from the sites that host them: Wikimedia Commons (upload.wikimedia.org), GitHub (avatars.githubusercontent.com and raw.githubusercontent.com), Steam's image server, Google Fonts (fonts.gstatic.com) for the animated pictures, and wsrv.nl, a free image service that makes Steam pictures and Prism icons square. Like any website, those sites see your IP address when a picture loads. If you put a picture in a profile, Discord loads it from there for everyone who sees your status.

## Share codes

A share code is just your profile written as text. It is only shared if you copy it and send it to someone. Codes never include your Application ID.

## Cookies

The app runs its window as a small page on your own PC and uses one cookie, only so other programs can't open that page. There are no tracking or advertising cookies, so there is nothing to consent to.

## Children

The app does not collect personal information from anyone. Discord requires you to be at least 13, or older where your country says so.

## Email

If you email me, I only use your email to reply. I don't share it or add it to any list.

## Changes

If this policy changes, the new version will be on this page with a new date.

## Contact

Legend, LegendN121121@gmail.com
