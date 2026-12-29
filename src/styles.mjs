/**
 * Client styles aligned with the sibling Presend Proofreader plugin:
 * warm-theme card surfaces, serif marks, light text actions, native modal
 * dialog chrome, and DSH theme tokens for all colors.
 */

export const UI_CSS = `
.dsh-pa-dock {
  box-sizing: border-box;
  flex: none;
  width: calc(
    100% -
    var(--dsh-composer-side-clearance) -
    var(--dsh-composer-side-clearance) -
    var(--dsh-composer-dock-inset) -
    var(--dsh-composer-dock-inset) -
    var(--dsh-composer-dock-inset) -
    var(--dsh-composer-dock-inset)
  );
  max-width: calc(
    var(--dsh-composer-card-max-width) -
    var(--dsh-composer-dock-inset) -
    var(--dsh-composer-dock-inset) -
    var(--dsh-composer-dock-inset) -
    var(--dsh-composer-dock-inset)
  );
  margin: 0 auto 2px;
}
.dsh-pa-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.dsh-pa-surface {
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1, transparent);
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1));
  box-shadow: var(--dsw-elevation-panel, none);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  line-height: 20px;
}
.dsh-pa-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 4px 6px 4px 11px;
}
.dsh-pa-head-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-pa-mark {
  flex: none;
  font-family: "Songti SC", STSong, "Noto Serif SC", serif;
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
}
.dsh-pa-list {
  display: flex;
  flex-direction: column;
  max-height: 220px;
  overflow: auto;
  border-top: 1px solid var(--dsw-alias-border-l1, transparent);
}
.dsh-pa-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 4px 6px 4px 11px;
}
.dsh-pa-candidate {
  width: 100%;
  margin: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  appearance: none;
}
.dsh-pa-candidate:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.dsh-pa-candidate-action {
  flex: none;
  padding: 3px 7px;
  color: var(--dsw-alias-brand-primary);
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
}
.dsh-pa-row + .dsh-pa-row {
  border-top: 1px solid var(--dsw-alias-border-l1, transparent);
}
@media (hover: hover) {
  .dsh-pa-row:hover {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent));
  }
}
.dsh-pa-row-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dsh-pa-row-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-pa-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 7px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary));
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-pa-btn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent));
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-pa-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-pa-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.dsh-pa-btn-primary {
  color: var(--dsw-alias-brand-primary);
  font-weight: 600;
}
.dsh-pa-btn-quiet {
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary));
}
.dsh-pa-btn-success {
  color: var(--dsw-alias-state-success-primary);
  font-weight: 600;
}
.dsh-pa-btn-danger {
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}
.dsh-pa-btn-solid {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
@media (hover: hover) {
  .dsh-pa-btn-solid:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 34%, var(--dsw-alias-bg-base));
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-pa-status {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 4px 6px 4px 11px;
  border-color: var(--dsw-alias-state-success-primary);
}
.dsh-pa-status-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-state-success-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-pa-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-family: "Songti SC", STSong, "Noto Serif SC", serif;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-pa-toggle:hover {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent));
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-pa-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-pa-popover {
  position: fixed;
  z-index: 9999;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 440px;
  max-width: calc(100vw - 16px);
  max-height: min(560px, 82vh);
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l1, transparent);
  border-radius: var(--dsw-radius-md, 10px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-overlay, var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1))));
  box-shadow: var(--dsw-elevation-prominent, var(--dsw-elevation-panel, none));
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
}
.dsh-pa-popover:focus {
  outline: none;
}
.dsh-pa-pop-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 12px 4px;
}
.dsh-pa-pop-title {
  flex: 1;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  font-weight: 600;
}
.dsh-pa-pop-body {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
  padding: 4px 12px 12px;
  overflow: auto;
  overscroll-behavior: contain;
}
.dsh-pa-note {
  margin: 4px 0 0;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-size: 11px;
  line-height: 1.6;
}
.dsh-pa-note-error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-pa-section {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--dsw-alias-border-l1, transparent);
}
.dsh-pa-section-title {
  margin-bottom: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  font-weight: 600;
}
.dsh-pa-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 4px 0;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 20px;
  cursor: pointer;
}
.dsh-pa-check input {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 2px 0 0;
  accent-color: var(--dsw-alias-state-success-primary);
}
.dsh-pa-check-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.dsh-pa-check-title {
  color: var(--dsw-alias-label-primary);
}
.dsh-pa-check-sub {
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-size: 11px;
  line-height: 16px;
}
.dsh-pa-action-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.dsh-pa-action-row .dsh-pa-btn {
  flex: 1;
  border: 1px solid var(--dsw-alias-border-l1, transparent);
  text-align: center;
}
.dsh-pa-bulk-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
  padding: 4px 6px;
  border: 1px solid var(--dsw-alias-border-l1, transparent);
  border-radius: var(--dsw-radius-sm, 8px);
}
.dsh-pa-bulk-count {
  flex: 1;
  min-width: 64px;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-size: 11px;
  line-height: 18px;
}
.dsh-pa-pick {
  display: flex;
  align-items: center;
  flex: none;
  padding: 4px 0;
  cursor: pointer;
}
.dsh-pa-pick input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--dsw-alias-brand-primary);
  cursor: pointer;
}
.dsh-pa-pick input:disabled {
  cursor: default;
}
.dsh-pa-template-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, transparent);
}
.dsh-pa-template-row:last-child {
  border-bottom: 0;
}
.dsh-pa-template-row .dsh-pa-check {
  flex: 1;
  min-width: 0;
  padding: 4px 0;
}
.dsh-pa-template-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}
.dsh-pa-retry-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dsh-pa-dialog {
  position: fixed;
  inset: 0;
  z-index: 10000;
  box-sizing: border-box;
  width: min(560px, calc(100vw - 48px));
  max-height: min(640px, calc(100vh - 48px));
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: var(--dsw-radius-panel, 28px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-overlay));
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent, none);
  font-size: 14px;
}
@supports (height: 100dvh) {
  .dsh-pa-dialog {
    max-height: min(640px, calc(100dvh - 48px));
  }
}
.dsh-pa-dialog[open] {
  display: flex;
  flex-direction: column;
}
.dsh-pa-dialog::backdrop {
  background: var(--dsw-alias-bg-mask-1, transparent);
  backdrop-filter: var(--dsw-mask-blur, blur(4px));
}
.dsh-pa-dialog-form {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.dsh-pa-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  gap: 8px;
  padding: 22px 24px 12px;
}
.dsh-pa-modal-title {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 16px;
  font-weight: 500;
  line-height: 24px;
}
.dsh-pa-modal-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-pa-modal-close:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent));
  }
}
.dsh-pa-modal-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-pa-modal-close:disabled {
  opacity: 0.5;
  cursor: default;
}
.dsh-pa-modal-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  padding: 0 24px 16px;
  overflow: auto;
  overscroll-behavior: contain;
}
.dsh-pa-modal-description {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 14px;
  line-height: 22px;
}
.dsh-pa-modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: none;
  gap: 8px;
  padding: 8px 24px 24px;
}
.dsh-pa-modal-error {
  margin: 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-pa-form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
}
@media (max-width: 520px) {
  .dsh-pa-form-grid {
    grid-template-columns: 1fr;
  }
}
.dsh-pa-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.dsh-pa-field-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-pa-input {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
}
.dsh-pa-input::placeholder,
.dsh-pa-textarea::placeholder {
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
}
.dsh-pa-input:focus,
.dsh-pa-textarea:focus {
  outline: none;
  border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
}
.dsh-pa-input:disabled,
.dsh-pa-textarea:disabled {
  opacity: 0.6;
  cursor: default;
}
.dsh-pa-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 116px;
  max-height: 280px;
  padding: 12px 14px;
  border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-lg, 16px);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  field-sizing: content;
  resize: vertical;
}
.dsh-pa-hint {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.dsh-pa-dialog .dsh-pa-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  font-size: 12px;
}
`;
