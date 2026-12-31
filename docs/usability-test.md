# Sharp15 usability test: plan

A short test with 5 to 8 older adults. Each person uses the app alone, while one
facilitator watches and takes notes. Goal: find where they get stuck.

**Size:** 6 people to start. Add 2 more only if the first 6 are all very similar.
**Time:** 30 to 40 minutes per person. At most 2 people in one day.
**Where:** their home, or a quiet room in a community centre. A table and two
chairs. One chair must be sturdy (for the standing round).

## What we want to learn

1. Can a senior set up the app and reach Home without help?
2. Can they start a session and know what to do on the first round?
3. Can they do a camera round, or find “Skip for now” / “I did it” alone?
4. Can they stop, come back, and read Home without help?
5. Do they read the recap and understand the “Tomorrow” and “Come back
   tomorrow” lines?
6. Do they notice the routine cue (“After morning chai, your session is
   ready.”), and what do they think it means?

## Who to invite

- Ages 40 to 80, at least 2 people aged 65+.
- At least 2 who are not comfortable with apps and touch screens.
- At least 2 who read Hindi first, and at least 2 who read English first.
- Mix of men and women.
- Nobody who has seen or tested Sharp15 before.
- Do not pick only family who want to please you. Ask at least 3 people outside
  the family.

Invite script (short and honest):

> “I am making a simple daily brain exercise app for people our age. Can you
> try it for half an hour? I will not help you, because I want to see where it
> is confusing. There are no wrong answers. You can stop any time.”

## Setup checklist (do this before they sit down)

- [ ] Laptop or tablet is charged. Screen brightness is high. Volume is on.
- [ ] App is running on the test device: `pnpm --filter @sharp15/web dev`,
      then open `http://127.0.0.1:3100` in the browser. (The app is not on the
      internet yet. So the test device is the laptop or tablet that runs it.)
- [ ] Use a **fresh browser profile** for each person (for example, a new
      Chrome guest window, or a new profile named P1, P2, ...). This gives
      every person a first-time setup and no old data.
- [ ] Sit beside them, not in front. Do not touch the device or point at the
      screen.
- [ ] Printed observation sheet for this person, a pen, and a watch or phone
      for time.
- [ ] Small water bottle and tissues.
- [ ] Do **not** record video or audio of the person. Take written notes only.
- [ ] After each person: close their browser profile, or clear the app data on
      the device. Save the paper sheet in a folder.
- [ ] If the camera round asks for permission, do not click for them. Write
      down what they do.

## Consent (read aloud before you start)

> “Thank you for helping. This app is a brain and hand exercise. It is not a
> medicine and not a test of your memory. I will watch and write notes. I will
> not record your face or voice. I will not help you during the tasks, so
> please carry on as you would at home. If anything hurts, stop. If you want to
> stop for any reason, just say so. Is it okay to start?”

Write “consent: yes” on the sheet. If they say no, thank them and stop.

## Rules for the facilitator

- Do not help during a task. Do not point, tap, or say “try the green button”.
- You may say: “Keep going, as you would at home.” / “What are you thinking?”
  / “What would you do next?” / “Take your time.”
- Do not say “good”, “wrong”, “just tap here” or “it’s easy”.
- If they are stuck for 2 minutes: ask “What would you do if I were not here?”
  Write down that they were stuck. Then say “Let’s move to the next task.”
- Help only if they ask you directly two times, or if they want to stop. If you
  help, write down exactly what you did.
- Let them use their own way: thumbs, one finger, reading aloud, Hindi or
  English. That is useful data, not a mistake.
- Stop the session at once if they say anything hurts, or if they look tired
  or upset. The safety card says the same.

## Tasks (in order, about 25 minutes)

Give one task at a time, in these words. Do not add hints.

| # | Say this | What success looks like | Watch for |
|---|----------|-------------------------|-----------|
| 1 | “Please set it up for yourself, from the start.” | Reaches Home alone. Picks name, language, text size, routine, camera and voice. | Does the routine question confuse them? Do they pick a routine or skip? Is the text big enough? |
| 2 | “Start today’s session and do the first three questions.” | Taps “Start today’s session”, reads the safety card, taps “I am ready”, completes 3 rounds. | Do they read the safety card? Do they know how to answer? Do they ask what to do? |
| 3 | “Do this one.” (Stop at the first round that uses the camera.) | Tries the camera, or finds “Skip for now” or “I did it” alone. | Do they hold the phone or lean in? Do they wait for the camera? Do they find the skip link? |
| 4 | “Stop for now, then come back to the home screen. Tell me what you see.” | Finds “Stop for today”, returns to Home, and can say what the screen shows. | Do they find the small “Stop for today”? Do they notice the streak and the routine cue? What do they think “After morning chai, your session is ready” means? |
| 5 | “If you have energy, please finish the whole session and look at the last screen.” | Reaches the recap and can say what it shows. | How long does the first session take? Do they want to stop before the end? Do they read the recap chips? (Only if time and energy allow. Do not push.) |
| 6 | “Open History and tell me what you see.” | Opens History from Home and finds at least one score. | Can they find the History button? Do the bars and numbers make sense? |

Write the time and a short note on the sheet for every task while they do it.
Use the 1 to 3 stuck scale from the observation sheet.

## Short questions at the end (5 minutes)

Ask these, in your own words, and write the answers close to their words:

1. “What was easy for you today?”
2. “What was confusing or slow?”
3. “Would you do this again tomorrow? What would stop you?”
4. “What did the line about your daily routine mean to you?”
5. “Was anything too much or too long?”

Do not defend the app or explain it. Write down what they say.

## After all the sessions

- Count how many people hit each problem, and the worst stuck score for each.
- **Fix now:** any problem that 3 or more people hit, or any task where 2 or
  more people needed help.
- **Fix next:** a problem that 1 or 2 people hit with score 2 or more.
- **Leave:** a small pause (score 1) that only 1 person hit.
- Write a short list: top 3 problems, what each person said, and the change we
  will make. Look at it before the next test.

## After the test, clean up

- Close the fresh browser profile or clear the app's data on the device.
- Do not keep any personal details in the notes: use P1, P2, P3, not names.
- Keep the paper sheets in one folder. Keep them offline.
