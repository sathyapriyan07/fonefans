import { useEffect, useId, useMemo, useRef, useState } from 'react';
import './searchableSelect.css';

export default function SearchableSelect({ options, value, onChange, placeholder, disabled = false }) {
  const rootRef = useRef(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedOption = options.find(option => String(option.value) === String(value));
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return normalizedQuery
      ? options.filter(option => option.label.toLocaleLowerCase().includes(normalizedQuery))
      : options;
  }, [options, query]);

  useEffect(() => {
    const closeOnOutsideClick = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);

  const selectOption = option => {
    onChange(option.value);
    setQuery('');
    setOpen(false);
  };

  const handleKeyDown = event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(index => filteredOptions.length ? Math.min(index + 1, filteredOptions.length - 1) : -1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(index => filteredOptions.length ? index < 0 ? filteredOptions.length - 1 : Math.max(index - 1, 0) : -1);
    } else if (event.key === 'Enter' && open && filteredOptions[activeIndex]) {
      event.preventDefault();
      selectOption(filteredOptions[activeIndex]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  return <div className="searchable-select" ref={rootRef}>
    <input
      type="text"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={listId}
      aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
      aria-haspopup="listbox"
      autoComplete="off"
      disabled={disabled}
      placeholder={open ? placeholder : selectedOption?.label || placeholder}
      value={open ? query : selectedOption?.label || ''}
      onFocus={() => { setQuery(''); setActiveIndex(-1); setOpen(true) }}
      onChange={event => { setQuery(event.target.value); setActiveIndex(-1); setOpen(true) }}
      onKeyDown={handleKeyDown}
    />
    {open && <div className="searchable-select-options" id={listId} role="listbox">
      {filteredOptions.length
        ? filteredOptions.map((option, index) => <div
          key={option.value}
          id={`${listId}-option-${index}`}
          role="option"
          aria-selected={index === activeIndex}
          className={index === activeIndex ? 'active' : ''}
          onMouseEnter={() => setActiveIndex(index)}
          onMouseDown={event => event.preventDefault()}
          onClick={() => selectOption(option)}
        >{option.label}</div>)
        : <p className="searchable-select-empty" role="status">No matches found.</p>}
    </div>}
  </div>;
}
