import { useRef, useState } from 'react';
import type { Lesson } from '../content/course';
import { getSong } from '../content/songs';
import { EarStep, RhythmStep } from './Games';
import { PlayAlong } from './PlayAlong';
import { CardsStep, FindStep } from './Steps';
import { Icon } from './Icon';
import { PASS_STARS } from '../progress';

interface Props {
  lesson: Lesson;
  /** The lesson after this one, if any. */
  nextLesson?: Lesson;
  /** Best stars so far on this lesson. */
  bestStars?: number;
  /** Songs need PASS_STARS to move on (off when a grown-up has opened every lesson). */
  mustPass?: boolean;
  onComplete: (stars: number) => void;
  onExit: () => void;
  onNextLesson: () => void;
}

export function LessonView({
  lesson,
  nextLesson,
  bestStars,
  mustPass = true,
  onComplete,
  onExit,
  onNextLesson,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const playStars = useRef<number[]>([]);
  const step = lesson.steps[stepIndex]!;
  const isLast = stepIndex === lesson.steps.length - 1;

  const advance = () => {
    if (isLast) {
      if (nextLesson) onNextLesson();
      else onExit();
    } else setStepIndex(stepIndex + 1);
  };

  /** Steps without a song finish with 3 stars; with songs, the lesson gets the song's stars. */
  const finishStep = (stars?: number) => {
    if (stars !== undefined) playStars.current[stepIndex] = stars;
    if (isLast) {
      const results = playStars.current.filter((s) => s !== undefined);
      onComplete(results.length ? Math.min(...results) : 3);
    }
  };

  const nextLabel = isLast ? (nextLesson ? 'Next lesson' : 'Back to map') : 'Next';
  // Replaying a lesson that's already passed never holds anyone back.
  const passStars = mustPass && (bestStars ?? 0) < PASS_STARS ? PASS_STARS : undefined;

  return (
    <div className="lesson">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onExit} aria-label="Back to lessons">
          <Icon name="back" size={20} />
          <span>Lessons</span>
        </button>
        <h1>{lesson.title}</h1>
        {lesson.steps.length > 1 && (
          <div className="steps" aria-label={`Step ${stepIndex + 1} of ${lesson.steps.length}`}>
            {lesson.steps.map((_, i) => (
              <span key={i} className={i < stepIndex ? 'done' : i === stepIndex ? 'on' : ''} />
            ))}
          </div>
        )}
      </header>
      <main className="lesson-body" key={stepIndex}>
        {step.kind === 'cards' && (
          <CardsStep
            cards={step.cards}
            onDone={() => {
              finishStep();
              advance();
            }}
          />
        )}
        {step.kind === 'find' && (
          <FindStep
            prompts={step.prompts}
            onDone={() => {
              finishStep();
              advance();
            }}
          />
        )}
        {step.kind === 'rhythm' && (
          <RhythmStep
            game={step.game}
            patterns={step.patterns}
            bpm={step.bpm}
            beatsPerBar={step.beatsPerBar}
            onDone={() => {
              finishStep();
              advance();
            }}
          />
        )}
        {step.kind === 'ear' && (
          <EarStep
            game={step.game}
            rounds={step.rounds}
            pool={step.pool}
            length={step.length}
            minGap={step.minGap}
            onDone={() => {
              finishStep();
              advance();
            }}
          />
        )}
        {step.kind === 'play' && (
          <PlayAlong
            song={getSong(step.song)}
            intro={step.intro}
            practice={step.practice}
            bestStars={step.names === false ? 3 : bestStars}
            onFinish={(s) => finishStep(s.stars)}
            passStars={passStars}
            next={{ label: nextLabel, go: advance }}
          />
        )}
      </main>
    </div>
  );
}
