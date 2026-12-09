import { t } from '../shared/i18n';
import type { Locale } from '../shared/types';
import type { FieldSchema } from './schema';

interface ParsedColor {
  hex: string;
  alpha: number; // 0..1
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function toHexByte(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
}

export function parseCssColor(raw: string | undefined): ParsedColor {
  const fallback: ParsedColor = { hex: '#888888', alpha: 1 };
  if (!raw) return fallback;
  const s = raw.trim();

  // #rgb
  const hex3 = /^#([0-9a-fA-F]{3})$/.exec(s);
  if (hex3) {
    const [r, g, b] = hex3[1].split('');
    return { hex: `#${r}${r}${g}${g}${b}${b}`.toLowerCase(), alpha: 1 };
  }

  // #rrggbb
  const hex6 = /^#([0-9a-fA-F]{6})$/.exec(s);
  if (hex6) {
    return { hex: `#${hex6[1].toLowerCase()}`, alpha: 1 };
  }

  // #rrggbbaa
  const hex8 = /^#([0-9a-fA-F]{8})$/.exec(s);
  if (hex8) {
    const h = hex8[1].toLowerCase();
    const a = parseInt(h.slice(6, 8), 16) / 255;
    return { hex: `#${h.slice(0, 6)}`, alpha: Number(a.toFixed(2)) };
  }

  // rgb(r, g, b) or rgba(r, g, b, a)
  const rgbMatch =
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(
      s
    );
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    const a = rgbMatch[4] !== undefined ? clamp(Number(rgbMatch[4]), 0, 1) : 1;
    return {
      hex: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`,
      alpha: Number(a.toFixed(2)),
    };
  }

  return fallback;
}

export function formatColorWithAlpha(hex: string, alpha: number): string {
  const cleanHex = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : '#888888';
  const clampedAlpha = clamp(Math.round(alpha * 100) / 100, 0, 1);
  if (clampedAlpha >= 1) {
    return cleanHex;
  }
  const r = parseInt(cleanHex.slice(1, 3), 16);
  const g = parseInt(cleanHex.slice(3, 5), 16);
  const b = parseInt(cleanHex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
}

function parseNumericValue(raw: string | undefined, fallbackMin: number): number {
  if (!raw) return fallbackMin;
  const num = parseFloat(raw);
  return Number.isFinite(num) ? num : fallbackMin;
}

export interface ControlRenderContext {
  locale: Locale;
  effectiveValue: string | boolean | undefined;
  presetValue: string | boolean | undefined;
  isOverridden: boolean;
  onChange: (newValue: string | boolean | undefined) => void;
  onResetToPreset: () => void;
  onClearToDefault: () => void;
}

export function createFieldElement(
  schema: FieldSchema,
  ctx: ControlRenderContext
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'mpc-field';
  row.dataset.fieldPath = schema.path;

  const header = document.createElement('div');
  header.className = 'mpc-field-header';

  const labelWrap = document.createElement('div');
  labelWrap.className = 'mpc-field-title-wrap';

  const label = document.createElement('label');
  label.className = 'mpc-field-label';
  label.textContent = t(ctx.locale, schema.labelKey);
  labelWrap.appendChild(label);

  if (ctx.isOverridden) {
    const badge = document.createElement('span');
    badge.className = 'mpc-modified-dot';
    badge.title = t(ctx.locale, 'badgeModified');
    labelWrap.appendChild(badge);
  }

  const actions = document.createElement('div');
  actions.className = 'mpc-field-actions';

  if (ctx.isOverridden) {
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'mpc-icon-btn';
    resetBtn.textContent = '↺';
    resetBtn.title = t(ctx.locale, 'btnResetField');
    resetBtn.addEventListener('click', ctx.onResetToPreset);
    actions.appendChild(resetBtn);
  }

  const hasEffective =
    schema.type === 'toggle'
      ? ctx.effectiveValue === true
      : typeof ctx.effectiveValue === 'string' && ctx.effectiveValue.trim() !== '';

  if (hasEffective && schema.type !== 'toggle') {
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'mpc-icon-btn';
    clearBtn.textContent = '✕';
    clearBtn.title = t(ctx.locale, 'btnClearField');
    clearBtn.addEventListener('click', ctx.onClearToDefault);
    actions.appendChild(clearBtn);
  }

  header.appendChild(labelWrap);
  header.appendChild(actions);
  row.appendChild(header);

  const desc = document.createElement('div');
  desc.className = 'mpc-field-desc';
  desc.textContent = t(ctx.locale, schema.descKey);
  row.appendChild(desc);

  const body = document.createElement('div');
  body.className = 'mpc-field-control';

  if (schema.type === 'color' || schema.type === 'colorAlpha') {
    body.appendChild(renderColorControl(schema, ctx));
  } else if (schema.type === 'slider') {
    body.appendChild(renderSliderControl(schema, ctx));
  } else if (schema.type === 'font') {
    body.appendChild(renderFontControl(schema, ctx));
  } else if (schema.type === 'toggle') {
    body.appendChild(renderToggleControl(ctx));
  } else {
    body.appendChild(renderTextControl(schema, ctx));
  }

  row.appendChild(body);
  return row;
}

function renderColorControl(schema: FieldSchema, ctx: ControlRenderContext): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mpc-color-wrap';

  const currentStr = typeof ctx.effectiveValue === 'string' ? ctx.effectiveValue : '';
  const parsed = parseCssColor(currentStr);

  const topRow = document.createElement('div');
  topRow.className = 'mpc-color-row';

  const swatchWrap = document.createElement('label');
  swatchWrap.className = 'mpc-color-swatch';
  swatchWrap.style.background = currentStr || 'transparent';

  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = parsed.hex;
  swatchWrap.appendChild(colorInput);

  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.className = 'mpc-input';
  textInput.value = currentStr;
  textInput.placeholder = t(ctx.locale, 'colorPlaceholder');

  topRow.appendChild(swatchWrap);
  topRow.appendChild(textInput);
  wrap.appendChild(topRow);

  let alphaSlider: HTMLInputElement | undefined;
  let alphaValueLabel: HTMLSpanElement | undefined;

  if (schema.type === 'colorAlpha') {
    const alphaRow = document.createElement('div');
    alphaRow.className = 'mpc-alpha-row';

    const alphaTitle = document.createElement('span');
    alphaTitle.className = 'mpc-alpha-label';
    alphaTitle.textContent = t(ctx.locale, 'alphaLabel');

    alphaSlider = document.createElement('input');
    alphaSlider.type = 'range';
    alphaSlider.className = 'mpc-range';
    alphaSlider.min = '0';
    alphaSlider.max = '100';
    alphaSlider.step = '1';
    alphaSlider.value = String(Math.round(parsed.alpha * 100));

    alphaValueLabel = document.createElement('span');
    alphaValueLabel.className = 'mpc-alpha-val';
    alphaValueLabel.textContent = `${Math.round(parsed.alpha * 100)}%`;

    alphaSlider.addEventListener('input', () => {
      const pct = Number(alphaSlider!.value);
      const nextAlpha = pct / 100;
      const baseHex = parseCssColor(textInput.value || colorInput.value).hex;
      const nextCss = formatColorWithAlpha(baseHex, nextAlpha);
      textInput.value = nextCss;
      swatchWrap.style.background = nextCss;
      alphaValueLabel!.textContent = `${pct}%`;
      ctx.onChange(nextCss);
    });

    alphaRow.appendChild(alphaTitle);
    alphaRow.appendChild(alphaSlider);
    alphaRow.appendChild(alphaValueLabel);
    wrap.appendChild(alphaRow);
  }

  colorInput.addEventListener('input', () => {
    const currentAlpha = alphaSlider ? Number(alphaSlider.value) / 100 : 1;
    const nextCss =
      schema.type === 'colorAlpha' && currentAlpha < 1
        ? formatColorWithAlpha(colorInput.value, currentAlpha)
        : colorInput.value;
    textInput.value = nextCss;
    swatchWrap.style.background = nextCss;
    ctx.onChange(nextCss);
  });

  textInput.addEventListener('input', () => {
    const nextVal = textInput.value;
    swatchWrap.style.background = nextVal.trim() || 'transparent';
    const nextParsed = parseCssColor(nextVal);
    colorInput.value = nextParsed.hex;
    if (alphaSlider && alphaValueLabel) {
      const pct = Math.round(nextParsed.alpha * 100);
      alphaSlider.value = String(pct);
      alphaValueLabel.textContent = `${pct}%`;
    }
    ctx.onChange(nextVal);
  });

  return wrap;
}

function renderSliderControl(schema: FieldSchema, ctx: ControlRenderContext): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mpc-slider-row';

  const currentStr = typeof ctx.effectiveValue === 'string' ? ctx.effectiveValue : '';
  const min = schema.min ?? 0;
  const max = schema.max ?? 100;
  const step = schema.step ?? 1;
  const unit = schema.unit ?? '';

  const range = document.createElement('input');
  range.type = 'range';
  range.className = 'mpc-range';
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.value = String(clamp(parseNumericValue(currentStr, min), min, max));

  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.className = 'mpc-input mpc-input-compact';
  textInput.value = currentStr;
  textInput.placeholder = `${min}${unit}`;

  range.addEventListener('input', () => {
    const nextVal = `${range.value}${unit}`;
    textInput.value = nextVal;
    ctx.onChange(nextVal);
  });

  textInput.addEventListener('input', () => {
    const num = parseFloat(textInput.value);
    if (Number.isFinite(num)) {
      range.value = String(clamp(num, min, max));
    }
    ctx.onChange(textInput.value);
  });

  wrap.appendChild(range);
  wrap.appendChild(textInput);
  return wrap;
}

function renderFontControl(schema: FieldSchema, ctx: ControlRenderContext): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mpc-font-wrap';

  const currentStr = typeof ctx.effectiveValue === 'string' ? ctx.effectiveValue : '';

  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.className = 'mpc-input';
  textInput.value = currentStr;
  textInput.placeholder = t(ctx.locale, 'textPlaceholder');
  textInput.addEventListener('input', () => {
    ctx.onChange(textInput.value);
  });
  wrap.appendChild(textInput);

  if (schema.fontChips && schema.fontChips.length > 0) {
    const chipsRow = document.createElement('div');
    chipsRow.className = 'mpc-chip-row';
    for (const chip of schema.fontChips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mpc-chip';
      btn.textContent = chip.label;
      btn.title = chip.value;
      btn.addEventListener('click', () => {
        textInput.value = chip.value;
        ctx.onChange(chip.value);
      });
      chipsRow.appendChild(btn);
    }
    wrap.appendChild(chipsRow);
  }

  return wrap;
}

function renderToggleControl(ctx: ControlRenderContext): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'mpc-toggle';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = ctx.effectiveValue === true;

  const track = document.createElement('span');
  track.className = 'mpc-toggle-track';

  checkbox.addEventListener('change', () => {
    ctx.onChange(checkbox.checked);
  });

  wrap.appendChild(checkbox);
  wrap.appendChild(track);
  return wrap;
}

function renderTextControl(schema: FieldSchema, ctx: ControlRenderContext): HTMLElement {
  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.className = 'mpc-input';
  textInput.value = typeof ctx.effectiveValue === 'string' ? ctx.effectiveValue : '';
  textInput.placeholder = schema.placeholder ?? t(ctx.locale, 'textPlaceholder');
  textInput.addEventListener('input', () => {
    ctx.onChange(textInput.value);
  });
  return textInput;
}
