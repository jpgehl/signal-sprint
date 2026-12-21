# Signal Sprint

**[Play the game](https://jpgehl.github.io/signal-sprint/)** · [Spectator display](https://jpgehl.github.io/signal-sprint/?view=spectator) · [Development story](AI_SHOWCASE.md)

A 45-second, three-lane race for an esports booth. Enter three initials, use the arrow keys or touch controls and race the best local run. The first player sets the ghost. Choose **Next player** to pass the kiosk on. No account is required.

## For judges

Open the game in a desktop browser. The first three gates teach the controls. Try a second run in the same browser profile to race a replay of the best run. Open the spectator display on the same computer to see the leaderboard update. A different browser or device has its own scores. Local play and scoring work without a network after the page and assets load. A fresh load from GitHub Pages needs internet access.

Built for the Event Mini Game category with React, TypeScript and Vite. I used IntelliJ IDEA for project setup and JetBrains Air for prompting, planning, design and review. The course uses original SVG runners, CSS track art and synthesized sound. It requires no external game data.

## Run locally

Use Node.js 24 and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (for example, `http://localhost:5173/signal-sprint/`). Enter three letters or numbers for your player initials, then press **Start race**. Use the left and right arrow keys or the large on-screen touch controls to switch lanes. A 3–2–1–GO countdown precedes each run; press **M** or use the sound button to mute effects. Scores and each initials' personal best are saved locally in this browser.

The desktop start screen keeps player entry, today's champion, and the top five players (each player's best run, one row per set of initials) visible together without scrolling. On small landscape screens such as 568×320 the hero and initials entry sit side by side so **Start race** stays on screen.

## Opening

The first gate is in the centre lane; the second is in the left lane and the third returns to centre. Follow the on-track move cue (and highlighted touch control) to learn the lane-change mechanic.

## Progressive guidance

Warm-up shows the next two safe lanes and gives move instructions for the opening gates. Acceleration keeps the two-lane preview, Pressure reduces it to the next lane, and Surge and Overdrive remove the preview so players must read the course. Gates stay visible throughout; Normal gates are rectangular, Lock gates have clipped octagonal corners, and Precision gates have pointed silhouettes, in addition to their distinct colors.

## Gate types

- **Lock** requires 300 ms in the correct lane. **Deep Lock** requires 500 ms at 23.5, 32.95 and 37.55 seconds. The meter fills while you stay in that lane. When the meter reads **STAY**, keep that lane through the gate. Leaving it restarts the hold.
- **Split** offers two ways to keep your combo. At 15.5 seconds, choose centre for the safe route or right for +100. At 20.5 seconds, choose centre or take the left risk route for +100. The third lane breaks the combo. Risk points are awarded once per gate, outside the combo multiplier.
- **Precision** clears from the correct lane. Enter 101–250 ms before crossing for **PERFECT** (+100) or 251–450 ms for **GREAT** (+50). Entering earlier earns **SAFE** and 1–100 ms earns **LATE**, both with no timing bonus.

## Overdrive finish

Overdrive starts at 39 seconds. The six gates arrive every 900 ms in this order — left Lock, right Normal, centre Lock, left Normal, right Lock, left Precision. After the centre Lock, the fifth signal offers an optional +150 on the right at 41.85 seconds. You have 450 ms to return to the left for the 42.3-second gate. The last gate at 44.1 seconds fixes the final lane and move count. The remaining 0.9 seconds show the finish.

## Risk versus reward

At 25 seconds, the left-lane gate keeps a clean combo route open; the next gate is in the centre at 26.5 seconds. Between them, a marked right-lane detour offers **+150** at 25.75 seconds. Taking it means two quick lane changes to reach the bonus and a return to the centre before the next gate; missing that gate resets the combo, while skipping the bonus keeps the safer line. The course and bonus are fixed for every player, and the course version is bumped so older records stay out of the new rankings.

## Offline booth leaderboard

The local leaderboard ranks the top 10 runs and shows the daily champion. Runs rank by score, then by fewest unnecessary lane changes, then by earliest completion timestamp. The 500 highest runs are retained for ranking, while player bests, daily champions and the Most Efficient Run are stored independently, so they remain available even when a run falls out of the ranked history. Matching three-character initials share a personal best. There is no network service or account system, so scores are limited to browsers on the same device/profile. Records are stored under a course/scoring version; when the course or scoring rules change, previous-version scores and ghosts remain on the device but are not loaded into the new rankings.

Most Efficient Run considers only full clears and ranks them by fewest unnecessary moves, then score, then completion time. Unnecessary moves are lane changes beyond the shortest route through the gates and bonuses actually collected; bumping into a lane boundary does not count as a move.

Results lead with the grade, score and ghost outcome, followed by key stats, a coaching tip and replay controls. Detailed results include the race timeline, personal best, efficiency and leaderboard standing.

The **Your Race** timeline shows every gate and bonus at its race time, highlights misses, reports gate accuracy, and explains the longest combo and remaining gates needed for the full-clear bonus.

The ghost duel is tied if both score and extra moves match. On the leaderboard the earlier finish still ranks higher, as shown in the **Leaderboard tiebreak**.

- Open the spectator display on a second monitor at `http://localhost:5173/signal-sprint/?view=spectator`. It refreshes when scores change in another open tab/window on the same browser profile.
- Open organizer controls at `http://localhost:5173/signal-sprint/?view=organizer`. To clear the local leaderboard, type `RESET` and confirm; a player window showing completed results returns to player entry when the reset succeeds. This control is not password-protected; keep the organizer page with booth staff.
- The in-game **Open spectator display** link opens the spectator page in a new tab.

## Attract mode

After 20 seconds without interaction on the player-entry or results screen, the booth automatically replays the saved Ghost Rival run and displays today's champion, the all-time high score, and a large **Tap to Play** prompt. Any keyboard, pointer, wheel, or touch interaction returns to player entry. A pointer/touch wake consumes only the click from that same gesture; a keyboard wake does not suppress later clicks. If no ghost has been recorded yet, a fixed scripted demo clears the gates, collects bonuses, builds a combo, and races through the final sprint. The demo is not ranked and never changes leaderboard or ghost records.

## Ghost Rival

Signal Sprint saves the lane inputs and timestamps for the best-ranked run with a replay. The pre-race screen puts the rival front and centre with their initials, score, gates cleared and bonuses collected. The live duel shows both scores and the gap. Lead changes appear above the track. Overtakes have a distinct sound. Live leads use points alone. Efficiency breaks ties at the finish. The translucent replay, bonus markers and lead changes all use the same deterministic course and scoring rules, entirely offline.

- The first finished run with a valid three-character name establishes the ghost. Ghost selection uses the same score, unnecessary-move, and completion-time ranking as the leaderboard.
- Older leaderboard entries do not contain lane histories, so the first replayable record starts with a new run rather than retroactively using a legacy score.
- Organizer **Reset leaderboard** clears both leaderboard scores and the saved ghost rival.

Checkpoint gaps at 10, 20, 30 and 40 seconds count only points earned up to each mark. The results compare all four gaps and the finish against the same ghost. **Rematch** repeats that opponent. If the best replay changed, **Race best** starts against the new record.

## Grades and coaching

Course 8 has a maximum of 7,800 points for a full combo, all five signals, both risk routes and nine Perfect timings. Results show points left to earn and one specific improvement for the next attempt. Grade thresholds use the unrounded score percentage. S+ requires 100%, S starts at 95%, A at 85%, B at 70% and C at 50%. Lower scores receive D. The new scoring version keeps older leaderboard entries and ghosts in separate browser storage.

## Scoring

| Action | Points |
| --- | ---: |
| Successful gate | +100 × combo multiplier |
| Precision PERFECT (101–250 ms before crossing) | +100 extra |
| Precision GREAT (251–450 ms before crossing) | +50 extra |
| Split risk route | +100 extra |
| Bonus collected | +150 |
| Three or four consecutive gates | 1.5× multiplier |
| Five or more consecutive gates | 2× multiplier |
| Full clear (all gates cleared) | +250 |

A missed gate resets the combo and plays the miss sound. Skipping a bonus is silent and keeps the combo intact. Bonus points are fixed.

## Checks

```bash
npm test
npm run build
```

## License

Original project code and artwork are available under the [MIT License](LICENSE). [Third-party notices](public/THIRD_PARTY_NOTICES.txt) cover the React runtime and bundled DM Mono and Space Grotesk fonts.
