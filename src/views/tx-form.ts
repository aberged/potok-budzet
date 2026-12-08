// The dialog of one transaction: a new one, the viewer's own to change, or
// someone else's to look at (and, for an editor, to delete).

import { html, nothing } from 'lit-html';
import { goals, liveCategories, liveParties, moneyAccounts } from '../model/config';
import { currencyLabel, monthName } from '../model/format';
import { txProblems, type TxKind } from '../model/tx';
import { closeDraft, editDraft, removeTx, saveTx, setDraftAmount } from '../store/actions';
import { isEditor, state, type TxDraft } from '../store/state';
import { button, dialog, field, label, notice, segments, select, ui, type Option } from './common';

export function txDialog(draft: TxDraft) {
  const t = ui.t;
  const { settings } = state;
  const tx = draft.tx;
  const ro = draft.readOnly;
  const problems = draft.tried ? txProblems(tx) : [];
  const accounts = moneyAccounts(settings);
  const goalAccounts = goals(settings);
  const transferable = [...accounts, ...goalAccounts];
  const parties = liveParties(settings);

  const kinds: Option<TxKind>[] = [
    { value: 'expense', label: label('expense') },
    { value: 'income', label: label('income') },
  ];
  if (transferable.length > 0) kinds.push({ value: 'transfer', label: goalAccounts.length > 0 && accounts.length === 0 ? t('saving') : t('transfer') });

  const categories = liveCategories(settings, tx.kind === 'income' ? 'income' : 'expense');
  // A category archived since still shows on the transactions that have it.
  const own = settings.categories.find((c) => c.id === tx.category && c.archived);
  const categoryOptions: Option<string>[] = [
    ...categories.map((c) => ({ value: c.id, label: c.name || t('unnamed') })),
    ...(own ? [{ value: own.id, label: own.name }] : []),
    { value: '', label: t('noCategory') },
  ];
  const accountOptions = (list: typeof transferable, none: string): Option<string>[] => [
    ...list.map((a) => ({ value: a.id, label: a.name })),
    { value: '', label: none },
  ];
  const rec = tx.rec ? settings.recurring.find((r) => r.id === tx.rec) : null;

  const title = draft.id === null ? t('newTx') : ro ? t('txDetails') : t('editTx');
  const body = html`<div class="pb-dialog-body pb-form" id="tx-form">
    ${rec && tx.due ? notice(t('confirmingDue', { title: rec.title, month: monthName(tx.due, t.lang) }), 'info', 'tx-recurring') : nothing}
    ${ro
      ? html`<p class="pb-muted pb-small" id="tx-author">${draft.creator ? t('enteredBy', { name: draft.creator }) : t('enteredByHidden')}</p>`
      : segments(tx.kind, kinds, (value) => editDraft((d) => (d.kind = value)), 'tx-kind', t('kind'))}
    <div class="pb-form-row">
      ${field(draft.amountText, setDraftAmount, {
        id: 'tx-amount',
        label: t('amount'),
        inputmode: 'decimal',
        placeholder: '0',
        maxlength: 20,
        suffix: currencyLabel(settings.currency, t.lang),
        className: 'pb-grow',
        error: problems.includes('amount'),
        disabled: ro,
        onEnter: () => void saveTx(),
      })}
      ${field(tx.date, (value) => editDraft((d) => (d.date = value)), {
        id: 'tx-date',
        label: t('date'),
        type: 'date',
        error: problems.includes('date'),
        disabled: ro,
      })}
    </div>
    ${tx.kind === 'transfer'
      ? html`<div class="pb-form-row">
          ${select(tx.account ?? '', accountOptions(transferable, t('noAccount')), (value) => editDraft((d) => (d.account = value || null)), {
            id: 'tx-from',
            label: t('fromAccount'),
            className: 'pb-grow',
            disabled: ro,
          })}
          ${select(tx.to ?? '', [{ value: '', label: t('pickAccount') }, ...transferable.map((a) => ({ value: a.id, label: a.name }))], (value) => editDraft((d) => (d.to = value || null)), {
            id: 'tx-to',
            label: t('toAccount'),
            className: 'pb-grow',
            disabled: ro,
          })}
        </div>
        ${problems.includes('to') ? html`<p class="pb-error-text">${t('problemTo')}</p>` : nothing}
        ${problems.includes('sameAccount') ? html`<p class="pb-error-text">${t('problemSameAccount')}</p>` : nothing}`
      : html`<div class="pb-form-row">
          ${select(tx.category ?? '', categoryOptions, (value) => editDraft((d) => (d.category = value || null)), {
            id: 'tx-category',
            label: t('category'),
            className: 'pb-grow',
            disabled: ro,
          })}
          ${accounts.length > 0
            ? select(tx.account ?? '', accountOptions(accounts, t('noAccount')), (value) => editDraft((d) => (d.account = value || null)), {
                id: 'tx-account',
                label: t('account'),
                className: 'pb-grow',
                disabled: ro,
              })
            : nothing}
        </div>
        ${parties.length > 0
          ? select(
              tx.party ?? '',
              [{ value: '', label: t('noParty') }, ...parties.map((p) => ({ value: p.id, label: p.name }))],
              (value) => editDraft((d) => (d.party = value || null)),
              { id: 'tx-party', label: label('party'), disabled: ro },
            )
          : nothing}`}
    ${settings.features.payee || tx.payee
      ? field(tx.payee, (value) => editDraft((d) => (d.payee = value)), {
          id: 'tx-payee',
          label: tx.kind === 'income' ? t('payer') : label('payee'),
          maxlength: 120,
          disabled: ro,
        })
      : nothing}
    ${field(tx.note, (value) => editDraft((d) => (d.note = value)), { id: 'tx-note', label: t('note'), multiline: true, maxlength: 500, disabled: ro })}
  </div>`;

  const canRemove = draft.id !== null && (isEditor() || !ro);
  const actions = html`${canRemove
      ? button(isEditor() ? t('delete') : t('voidTx'), () => removeTx(draft.id!), {
          kind: 'text',
          icon: 'trash',
          id: 'tx-remove',
          busy: state.busy[`remove:${draft.id}`] === true,
        })
      : nothing}
    <span class="pb-grow"></span>
    ${button(ro ? t('close') : t('cancel'), closeDraft, { kind: 'text', id: 'tx-cancel' })}
    ${ro ? nothing : button(t('save'), () => void saveTx(), { kind: 'primary', id: 'tx-save', busy: state.busy.tx === true })}`;

  return dialog(title, body, actions, { id: 'tx-dialog', symbol: tx.kind === 'income' ? 'income' : tx.kind === 'expense' ? 'expense' : 'transfer', onClose: closeDraft });
}
