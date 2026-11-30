interface Props {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}

/** The on/off switch (motion.css, .switch). */
export function Switch({ on, onChange, label, disabled }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="switch no-press"
    >
      <span aria-hidden className="switch__knob" />
    </button>
  );
}
