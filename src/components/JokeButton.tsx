import { useEffect, useRef, useState } from 'react';
import { JOKES } from '../audio/phrases';
import { speakLines } from '../audio/speech';
import { Avatar } from './Avatar';
import { Icon } from './Icon';

/** "Tell me a joke": the player's buddy tells a joke, with the punchline a moment later. */
export function JokeButton({ avatar }: { avatar: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const [punchline, setPunchline] = useState(false);
  const timer = useRef(0);
  // Start somewhere different each visit.
  const order = useRef(JOKES.map((_, i) => i).sort(() => Math.random() - 0.5));
  const next = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const tell = () => {
    const i = order.current[next.current % order.current.length]!;
    next.current++;
    setIndex(i);
    setPunchline(false);
    const j = JOKES[i]!;
    speakLines([j.setup, j.punchline], 1400);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPunchline(true), 3800);
  };

  const joke = index !== null ? JOKES[index] : null;
  return (
    <div className="joke-corner">
      {joke && (
        <button className="joke-bubble" onClick={() => setPunchline(true)}>
          <span>{joke.setup}</span>
          {punchline ? <strong>{joke.punchline}</strong> : <em>…</em>}
        </button>
      )}
      <button className="joke-ask" onClick={tell}>
        <Avatar id={avatar} size={30} />
        {joke ? 'Another one!' : 'Tell me a joke'}
        <Icon name="sound" size={16} />
      </button>
    </div>
  );
}
