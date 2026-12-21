# Signal Sprint | A fair finish

At 44.1 seconds the last gate is behind you. The clock runs to 45. Should one more press in that last fraction of a second cost you first place?

## From a prompt to a playable booth game

I used IntelliJ IDEA to set up and work with the React and TypeScript project. I used JetBrains Air to prompt, plan the game, work through the design and review it. I also worked with OpenAI Codex on implementation, gameplay review and automated tests.

I started with a constraint. Someone waiting at a booth should be able to learn the controls by watching the previous player. I kept the course to three lanes and two inputs. The design question became how to keep experienced players interested on the very same course.

At 41.85 seconds a bonus appears on the right. The next gate is on the left, just 450 milliseconds later. A player can skip the detour to protect the combo. The last 150 points are there for someone who wants to try again.

## A review question that changed the code

Once the full round worked, I asked for a review without adding features. We compared recorded input sequences. A perfect run took 55 moves. A tap after the finish line left the score at 7,800 but increased the move count to 56. The leaderboard uses extra moves to break ties, so that tap could decide a race.

I kept the 45-second format and made the last gate the scoring boundary. The remaining 900 milliseconds belong to the celebration. A second decision separated a race against the ghost from board order. Matching both points and efficiency earns a draw against the ghost. The earlier record still keeps its position on the board.

## How I checked the result

I turned those examples into [regression tests](src/refinements.test.tsx). One checks inputs immediately before, exactly at and after the finish. Another compares replayed results after a delayed input or a backward seek. A scripted browser run with emulated touch also cleared all 30 gates and earned all 7,800 points.

The useful part of AI-assisted review was getting from “this feels unfair” to two input sequences I could compare. That gave me a concrete reason to change the timing rule and a way to catch it if it ever breaks again.
