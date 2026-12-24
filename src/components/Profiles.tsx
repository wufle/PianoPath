import { useState } from 'react';
import { totalStars, type Profile } from '../progress';
import { AVATARS, Avatar } from './Avatar';
import { Logo } from './Home';
import { Icon } from './Icon';

interface Props {
  profiles: Profile[];
  activeId: string | null;
  onPick: (id: string) => void;
  onAdd: (name: string, avatar: string) => void;
  onRemove: (id: string) => void;
  onBack?: () => void;
}

export function Profiles({ profiles, activeId, onPick, onAdd, onRemove, onBack }: Props) {
  const [asked, setAdding] = useState(false);
  // With nobody left to pick, there's only the form.
  const adding = asked || profiles.length === 0;
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]!);
  const [editing, setEditing] = useState(false);

  return (
    <div className="profiles">
      {onBack && (
        <button className="icon-btn back" onClick={onBack}>
          <Icon name="back" />
          <span>Back</span>
        </button>
      )}
      <div className="logo big">
        <Logo size={44} />
        PianoPath
      </div>
      {!adding && (
        <>
          <h1>Who's playing?</h1>
          <div className="people">
            {profiles.map((p) => (
              <div className={`person${p.id === activeId ? ' active' : ''}`} key={p.id}>
                <button className="person-card" onClick={() => onPick(p.id)}>
                  <Avatar id={p.avatar} size={88} />
                  <strong>{p.name}</strong>
                  <small>
                    <Icon name="star" size={14} className="on" /> {totalStars(p)}
                  </small>
                </button>
                {editing && (
                  <button
                    className="remove"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => {
                      if (confirm(`Remove ${p.name} and all their stars?`)) onRemove(p.id);
                    }}
                  >
                    <Icon name="close" size={16} />
                  </button>
                )}
              </div>
            ))}
            <div className="person">
              <button className="person-card add" onClick={() => setAdding(true)}>
                <span className="add-icon">
                  <Icon name="plus" size={32} />
                </span>
                <strong>Add player</strong>
              </button>
            </div>
          </div>
          <button className="link" onClick={() => setEditing(!editing)}>
            {editing ? 'Done' : 'Edit players'}
          </button>
        </>
      )}
      {adding && (
        <form
          className="add-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onAdd(name, avatar);
            setName('');
            setAdding(false);
          }}
        >
          <div className="preview-avatar">
            <Avatar id={avatar} size={120} />
          </div>
          <h1>{profiles.length === 0 ? 'Let’s get you started' : 'New player'}</h1>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What's your name?"
            maxLength={20}
            autoFocus
            aria-label="Name"
          />
          <p className="label">Pick a buddy</p>
          <div className="avatars">
            {AVATARS.map((a) => (
              <button
                type="button"
                key={a}
                className={a === avatar ? 'on' : ''}
                onClick={() => setAvatar(a)}
                aria-label={a.replace('-', ' ')}
              >
                <Avatar id={a} size={48} />
              </button>
            ))}
          </div>
          <div className="row center">
            {profiles.length > 0 && (
              <button type="button" className="btn ghost" onClick={() => setAdding(false)}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn primary" disabled={!name.trim()}>
              Start playing
              <Icon name="next" size={18} />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
