/**
 * What the birds in Echo Parrot say. All of it is on screen, none of it is
 * spoken. They're cocky and they lose badly; they go for the playing and the
 * feathers, never for who the player is.
 */
import type { RivalId } from './parrot';

export type Moment =
  /** Before the battle. */
  | 'hello'
  /** The player copied it. */
  | 'copied'
  /** The player hit a wrong note. */
  | 'wrong'
  /** "Your turn, make something up." */
  | 'dare'
  /** It copied the player's tune. */
  | 'survived'
  /** It has heard this one. */
  | 'known'
  /** It messed up. */
  | 'slip'
  /** It messed up badly, and wants proof. */
  | 'fluke'
  /** The player proved it. */
  | 'proved'
  /** It's been plucked. */
  | 'lost'
  /** It won. */
  | 'won';

type Lines = Record<Moment, readonly string[]>;

export const TALK: Record<RivalId, Lines> = {
  crumbs: {
    hello: ['This is my bridge. Three notes. Try and keep up.', 'You got any bread? No? Then we battle.'],
    copied: ['Beginner’s luck.', 'Yeah, well, that was my easy one.', 'Who told you?'],
    wrong: [
      'Coo. As in, coo-l it.',
      'I’ve heard bins fall over better than that.',
      'That note was off. I eat off things. Still no.',
    ],
    dare: ['Go on then. Impress a pigeon.', 'Your go. I’ll be eating.'],
    survived: ['Easy. I didn’t even drop my chip.', 'That’s it? That’s the tune?'],
    known: ['Heard it.', 'You played that one already. I have a brain. It’s small, but it’s there.'],
    slip: ['There was gum on that note.', 'I was looking at a crumb!', 'My foot slipped. My good foot.'],
    fluke: ['No way. Do that again.', 'Fluke. Play it again, I dare you.'],
    proved: ['Okay. Rude.', 'I hate that you can do that.'],
    lost: ['Fine. Keep the bridge. It leaks.'],
    won: ['Bridge stays mine. Bring bread next time.'],
  },
  gary: {
    hello: ['Nice chips you had there. Had.', 'I’ve robbed bigger than you.'],
    copied: ['MINE. I mean, fine.', 'You stole that. Respect.', 'Hm. Bit salty.'],
    wrong: [
      'HA. HA. HA. That’s just my normal voice.',
      'Dropped it! And I eat what gets dropped.',
      'Was that you or the ferry?',
    ],
    dare: ['Your turn. Make it tasty.', 'Go on. I’ll have whatever you’re having.'],
    survived: ['Swallowed that whole.', 'Snatched it. Next.'],
    known: ['I already stole that one.', 'Leftovers? From you? Pathetic. I love leftovers.'],
    slip: ['There was a wasp!', 'Sand. In my throat. All of it.', 'I was distracted by a chip.'],
    fluke: ['The wind did that. Again!', 'Nah. Again. I wasn’t looking.'],
    proved: ['I feel sick. And I eat nappies.', 'Take it. Take the feather.'],
    lost: ['I’m bald. On a beach. Do you know what sunburn is?'],
    won: ['And I’m having your ice cream.'],
  },
  hoot: {
    hello: ['Who? You? Oh, this will be quick.', 'It’s four in the morning. I peak at five.'],
    copied: [
      'Who taught you that?',
      'Okay. You can stay for one more track.',
      'I turned my head all the way round for that.',
    ],
    wrong: ['Who invited you?', 'The dance floor just emptied.', 'I’ve heard smoke alarms with more groove.'],
    dare: ['Decks are yours. Don’t touch the mixer.', 'Your set. Make it weird.'],
    survived: ['Mixed it. Fixed it.', 'I could do that asleep. If I slept.'],
    known: ['You’re repeating the track.', 'Already played that tonight. Refund.'],
    slip: ['Technical fault! Technical fault!', 'Who put that note there?', 'Somebody bumped the decks.'],
    fluke: ['Rewind. Let me hear that again.', 'That was a glitch. Run it back.'],
    proved: ['Who ARE you?', 'I need to lie down. In daylight.'],
    lost: ['I’m going to bed. Tell no one what I look like.'],
    won: ['Lights up. Everybody out. Especially you.'],
  },
  magda: {
    hello: ['Ooh, is that your confidence? I’ll take it.', 'Nothing in here is stolen. Stop looking at the clock.'],
    copied: ['Give that back.', 'Shiny. I hate it.', 'I was going to do it that way.'],
    wrong: ['That note’s not worth anything.', 'I wouldn’t even steal that.', 'Broken. No refunds.'],
    dare: ['Show me something worth nicking.', 'Your go. Keep one wing on your wallet.'],
    survived: ['Mine now. Thanks.', 'Finders keepers.'],
    known: ['Darling, I stole that one already.', 'Second-hand. I can tell.'],
    slip: ['I dropped it! I never drop it!', 'That note was glued down!', 'Someone moved the shiny bit.'],
    fluke: ['Hang on. Do that again. Slowly. No reason.', 'Fake. Prove it’s real.'],
    proved: ['It’s real. I feel ill.', 'I’d pay for that. I never pay.'],
    lost: ['You’ve cleaned me out. That’s MY job.'],
    won: ['Pleasure robbing you.'],
  },
  valentina: {
    hello: ['You may look at me. Briefly.', 'I stand on one leg because two would be unfair to you.'],
    copied: ['Adequate. Don’t celebrate.', 'I sneezed that one, and you copied it. Sweet.', 'Fine. You have ears.'],
    wrong: ['My pool has gone cold.', 'Security?', 'I felt that in my knee. I only use the one.'],
    dare: ['Entertain me.', 'Your turn. Sparkle, or leave.'],
    survived: ['I improved it. You’re welcome.', 'Effortless. Obviously.'],
    known: ['Repeating an outfit? Here?', 'I’ve seen this act. I left early.'],
    slip: ['Who splashed me? WHO SPLASHED ME?', 'I meant to do that. It’s modern.', 'My agent will hear about this.'],
    fluke: ['An accident. Do it again, for the cameras.', 'Again. And this time I’ll be watching.'],
    proved: ['I’m not crying. It’s chlorine.', 'Turn the cameras off.'],
    lost: ['I look like a supermarket chicken. Fetch my robe.'],
    won: ['Autographs are by the exit. So are you.'],
  },
  mortimer: {
    hello: ['Take your time. I’m paid by the hour.', 'You look tired. Lie down. Right there is fine.'],
    copied: ['Still moving. Pity.', 'Lively. We’ll see how long that lasts.', 'I’ve buried better. Not many.'],
    wrong: ['Ooh. That one’s dead.', 'I’ll add it to the pile.', 'Rest in pieces.'],
    dare: ['Any last tunes?', 'Your turn. Speak up, they can’t hear you down there.'],
    survived: ['Picked it clean.', 'Delicious. A bit thin.'],
    known: ['You already buried that one.', 'Digging up old tunes. That’s my line.'],
    slip: ['Something just grabbed my foot.', 'That’s never happened in 90 years.', 'A chill. Did you feel a chill?'],
    fluke: ['That came from beyond. Do it again.', 'No living thing plays that twice. Go on.'],
    proved: ['You frighten me. I live in a graveyard.', 'I may have died a little.'],
    lost: ['Well. Dig me a small one.'],
    won: ['Plot 13 is free. Lovely view of the shed.'],
  },
  echo: {
    hello: ['Echo. The original. Everyone else is a copy.', 'You plucked all of them? Cute. I taught all of them.'],
    copied: ['You sound like me. Younger. Worse.', 'Careful. I nearly noticed you.', 'That’s my tune in your beak.'],
    wrong: [
      'Squawk. That means “no”.',
      'Even the crowd heard that, and they’re mostly pigeons.',
      'Try the other keys. All of them.',
    ],
    dare: ['Go on. Say something I haven’t said first.', 'Your turn. History is watching. So is Gary.'],
    survived: ['Copying is literally my job.', 'Said it better, too.'],
    known: ['Repeating yourself? I’m the parrot here.', 'Heard it. Said it. Bored of it.'],
    slip: ['The microphone did that!', 'I don’t make mistakes. I make remixes.', 'Cut the lights! CUT THE LIGHTS!'],
    fluke: ['Nobody does that to me twice. Try it.', 'Again. I want to see your hands.'],
    proved: ['Pretty bird. Pretty, awful bird.', 'Who’s coaching you? Is it Gary?'],
    lost: ['You’re the original now. I’ll be in the shed. Bald.'],
    won: ['And still undefeated. Tell your friends. I already did.'],
  },
  mirror: {
    hello: ['It’s you. But it never gets tired.'],
    copied: ['Same.', 'Again.', 'One more.', 'Longer.', 'Don’t blink.'],
    wrong: ['One of us slipped.', 'Not the same.', 'A crack in the glass.'],
    dare: ['…'],
    survived: ['…'],
    known: ['…'],
    slip: ['…'],
    fluke: ['…'],
    proved: ['…'],
    lost: ['…'],
    won: ['I’ll be here. Every time you look.'],
  },
};

/** The next line for a moment, going round so the same one doesn't come twice running. */
export function lineFor(id: RivalId, moment: Moment, turn: number): string {
  const lines = TALK[id][moment];
  return lines[turn % lines.length]!;
}
