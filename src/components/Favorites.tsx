import { useState } from 'react';
import { Check, Heart, Search, X } from 'lucide-react';
import type { UndoAction } from '../App';
import { savePins } from '../data/store';
import { samePins, SHELF_SIZE } from '../lib/shelf';
import { searchDrinks } from '../lib/drinkSearch';
import { DRINKS, findDrink, type Drink } from '../metrics/caffeine/drinks';
import { DrinkIcon } from './DrinkIcon';
import { Dialog } from './Dialog';

export interface FavoriteProps {
  drinks: Drink[];
  custom: Drink[];
  pins: string[];
  notify: (message: string, undo?: Omit<UndoAction, 'at'>) => void;
}

export function Favorites({ drinks, custom, pins, notify, close }: FavoriteProps & { close: () => void }) {
  const [original, setOriginal] = useState(pins);
  const [selected, setSelected] = useState(pins);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const conflict = !saving && (!samePins(original, pins) || selected.some((id) => !findDrink(id, custom)));
  const toggle = (id: string) => {
    if (saving) return;
    setError('');
    setSelected((old) =>
      old.includes(id) ? old.filter((item) => item !== id) : old.length < SHELF_SIZE ? [...old, id] : old,
    );
  };
  const save = async () => {
    if (saving || conflict) return;
    setSaving(true);
    try {
      const message = await savePins(selected, original);
      if (message) return setError(message);
      close();
      notify(selected.length ? 'Favorites saved' : 'Back to automatic picks', {
        run: () => savePins(original, selected),
        done: 'Previous favorites restored',
      });
    } catch {
      setError('Couldn’t save your favorites. Try again.');
    } finally {
      setSaving(false);
    }
  };
  const results = search.trim() ? searchDrinks(search, custom) : null;
  const matches = results?.matches ?? [...new Set([...drinks, ...custom, ...DRINKS])];
  const full = selected.length === SHELF_SIZE;
  return (
    <Dialog title="Your favorites" onClose={close} busy={saving}>
      <p className="sub">
        Pick up to six drinks in the order you want them. The other spots fill in automatically.
      </p>
      <div className="pin-tray">
        {Array.from({ length: SHELF_SIZE }, (_, i) => {
          const drink = selected[i] ? findDrink(selected[i], custom) : null;
          return drink ? (
            <button
              key={i}
              disabled={saving}
              onClick={() => toggle(drink.id)}
              title={drink.label}
              aria-label={'Unpin ' + drink.label}
            >
              <DrinkIcon kind={drink.kind} id={drink.id} />
              <X size={14} />
            </button>
          ) : (
            <span key={i} aria-hidden="true">
              {i + 1}
            </span>
          );
        })}
      </div>
      <label className="pin-search">
        <Search size={18} />
        <input
          type="search"
          placeholder="Search drinks"
          aria-label="Search favorites"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="pin-list" key={search}>
        {results?.portion && (
          <p className="sub">Favorites use full servings. Choose Log drink for a different portion.</p>
        )}
        {matches.map((drink) => {
          const selectedIndex = selected.indexOf(drink.id);
          const pinned = selectedIndex !== -1;
          return (
            <button
              key={drink.id}
              type="button"
              aria-pressed={pinned}
              disabled={saving || (full && !pinned)}
              onClick={() => toggle(drink.id)}
            >
              <DrinkIcon id={drink.id} kind={drink.kind} />
              <span>{drink.label}</span>
              <small>{drink.mg} mg</small>
              {pinned ? <Heart size={19} fill="currentColor" /> : <Heart size={19} />}
            </button>
          );
        })}
        {!matches.length && (
          <p className="sub">No match. Add a custom drink from Log drink to save it here.</p>
        )}
      </div>
      <div className="pin-save">
        {!conflict && (
          <>
            <span className="sub" role="status">
              {full ? 'Unpin a drink to swap it.' : selected.length + ' of ' + SHELF_SIZE + ' pinned'}
            </span>
            <button
              className="btn btn--key"
              disabled={saving}
              onClick={() => (samePins(original, selected) ? close() : void save())}
            >
              <Check size={17} />
              Done
            </button>
          </>
        )}
        {conflict && (
          <>
            <span role="alert">Favorites changed in another window.</span>
            <button
              className="btn"
              onClick={() => {
                setOriginal(pins);
                setSelected(pins);
                setError('');
              }}
            >
              Reload favorites
            </button>
          </>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
