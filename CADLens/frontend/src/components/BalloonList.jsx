import { tr, original } from '../i18n';
import { useState, useEffect } from 'react';
import axios from 'axios';
import { Trash2, ChevronDown, ChevronUp, AlertTriangle, Download, CheckSquare, X } from 'lucide-react';
import { API } from '../api';  // P17 fix: centralized URL

const TYPE_COLORS = {
  Dimension:        '#3b82f6',
  Linear:           '#3b82f6',
  Diameter:         '#06b6d4',
  Radius:           '#14b8a6',
  Chamfer:          '#8b5cf6',
  Thread:           '#ec4899',
  Angle:            '#f97316',
  Tolerance:        '#f59e0b',
  'Surface Finish': '#10b981',
  'GD&T':           '#6366f1',
  Note:             '#6b7280',
  balloon:          '#ef4444',
};

const DIMENSION_FIELDS = [
  { key: 'nominal_value',   label: 'Номинальный размер',      placeholder: 'Например: 39, 1845' },
  { key: 'units',           label: 'Единицы',              placeholder: 'Например: мм, °, дюйм' },
  { key: 'tolerance_upper', label: 'Верхнее отклонение',     placeholder: 'Например: +0.039' },
  { key: 'tolerance_lower', label: 'Нижнее отклонение',     placeholder: 'Например: -0.000' },
  { key: 'upper_limit',     label: 'Верхний предел',  placeholder: 'Например: 39.039' },
  { key: 'lower_limit',     label: 'Нижний предел',  placeholder: 'Например: 39.000' },
  { key: 'quantity',        label: 'Количество',   placeholder: 'Например: 4X, 2X' },
  { key: 'char_designator', label: 'Категория',     placeholder: 'Обычный, критический, справочный' },
  { key: 'inspection_tool', label: 'Средство контроля',    placeholder: 'Штангенциркуль, микрометр, КИМ' },
  { key: 'surface_finish',  label: 'Шероховатость',      placeholder: 'Например: Ra 1.6' },
  { key: 'process',         label: 'Операция / элемент',  placeholder: 'Например: сверление, точение' },
  { key: 'description',     label: 'Описание',         placeholder: 'Описание элемента' },
  { key: 'remarks',         label: 'Примечания',             placeholder: 'Дополнительные примечания' },
];

// Fields shown per annotation type in the expanded detail panel
const TYPE_FIELDS = {
  Dimension:        DIMENSION_FIELDS,
  Linear:           DIMENSION_FIELDS,
  Diameter:         DIMENSION_FIELDS,
  Radius:           DIMENSION_FIELDS,
  Chamfer:          DIMENSION_FIELDS,
  Thread:           DIMENSION_FIELDS,
  Angle:            DIMENSION_FIELDS,
  Tolerance: [
    { key: 'nominal_value',   label: 'Номинальный размер',     placeholder: 'Например: 0.150' },
    { key: 'units',           label: 'Единицы',             placeholder: 'Например: мм, °' },
    { key: 'tolerance_upper', label: 'Верхнее отклонение',    placeholder: 'Например: +0.050' },
    { key: 'tolerance_lower', label: 'Нижнее отклонение',    placeholder: 'Например: -0.050' },
    { key: 'upper_limit',     label: 'Верхний предел', placeholder: 'Например: 0.200' },
    { key: 'lower_limit',     label: 'Нижний предел', placeholder: 'Например: 0.100' },
    { key: 'char_designator', label: 'Категория',   placeholder: 'Критический, важный, обычный' },
    { key: 'inspection_tool', label: 'Средство контроля',  placeholder: 'Микрометр, штангенрейсмас' },
    { key: 'description',     label: 'Относится к',         placeholder: 'Элемент, к которому относится допуск' },
    { key: 'remarks',         label: 'Примечания',            placeholder: 'Дополнительные примечания' },
  ],
  'Surface Finish': [
    { key: 'nominal_value',   label: 'Значение Ra / Rz',     placeholder: 'Например: 1.6, 6.3' },
    { key: 'units',           label: 'Единицы',             placeholder: 'Например: мкм' },
    { key: 'process',         label: 'Операция',            placeholder: 'Например: шлифование, фрезерование' },
    { key: 'inspection_tool', label: 'Средство контроля',   placeholder: 'Профилометр' },
    { key: 'description',     label: 'Поверхность',       placeholder: 'Укажите поверхность' },
    { key: 'remarks',         label: 'Примечания',            placeholder: 'Дополнительные примечания' },
  ],
  'GD&T': [
    { key: 'tolerance_zone',  label: 'Поле допуска',    placeholder: 'Например: 0.05, Ø0.1' },
    { key: 'datum_ref',       label: 'Базы',    placeholder: 'Например: A, A-B' },
    { key: 'units',           label: 'Единицы',             placeholder: 'Например: мм' },
    { key: 'inspection_tool', label: 'Средство контроля',   placeholder: 'КИМ / индикатор' },
    { key: 'description',     label: 'Элемент',            placeholder: 'Контролируемый элемент' },
    { key: 'remarks',         label: 'Примечания',            placeholder: 'Дополнительные примечания' },
  ],
  Note: [
    { key: 'quantity',        label: 'Количество',          placeholder: 'Например: 62 шт.' },
    { key: 'material',        label: 'Материал',          placeholder: 'Например: сталь 45' },
    { key: 'description',     label: 'Описание',       placeholder: 'Полный текст примечания' },
    { key: 'remarks',         label: 'Примечания',           placeholder: 'Дополнительные примечания' },
  ],
  balloon: [
    { key: 'description',     label: 'Описание',       placeholder: 'К чему относится метка' },
    { key: 'remarks',         label: 'Примечания',           placeholder: 'Дополнительные примечания' },
  ],
};

const ALL_TYPES = [
  'Dimension',
  'Diameter',
  'Radius',
  'Chamfer',
  'Thread',
  'Angle',
  'Tolerance',
  'Surface Finish',
  'GD&T',
  'Note',
];

// ── Single inline input ───────────────────────────────────────────────────────
function DetailField({ label, value, placeholder, onSave }) {
  const [draft, setDraft] = useState(value || '');
  const [active, setActive] = useState(false);

  // P21 fix: sync draft when the parent balloon changes (different balloon selected)
  useEffect(() => {
    if (!active) setDraft(value || '');
  }, [value, active]);

  const commit = () => {
    setActive(false);
    if (draft !== (value || '')) onSave(draft);
  };

  return (
    <div className="detail-field">
      <label className="detail-label">{label}</label>
      <input
        className={`detail-input ${active ? 'detail-input--active' : ''}`}
        value={draft}
        placeholder={placeholder}
        onFocus={() => setActive(true)}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); }}
      />
    </div>
  );
}

// ── Type selector ─────────────────────────────────────────────────────────────
function TypeSelect({ value, onSave }) {
  return (
    <select
      className="type-select"
      value={value}
      onChange={e => onSave(e.target.value)}
    >
      {ALL_TYPES.map(t => (
        <option key={t} value={t}>{tr(t)}</option>
      ))}
    </select>
  );
}

// ── Expanded detail panel ─────────────────────────────────────────────────────
function DetailPanel({ balloon, onUpdate }) {
  const fields = TYPE_FIELDS[balloon.type] || TYPE_FIELDS['Note'];

  const getFieldValue = (key) => {
    if (balloon[key] !== undefined && balloon[key] !== null && balloon[key] !== '') {
      return balloon[key];
    }
    if (key === 'units') {
      if (balloon.type === 'Dimension') return balloon.text?.includes('°') ? '°' : 'mm';
      if (balloon.type === 'Tolerance') return balloon.text?.includes('°') ? '°' : 'mm';
      if (balloon.type === 'Surface Finish') return 'µm';
      if (balloon.type === 'GD&T') return 'mm';
    }
    return '';
  };

  const save = async (field, value) => {
    try {
      const { data } = await axios.put(`${API}/balloons/${balloon.id}`, { [field]: value });
      onUpdate(data);
    } catch (err) {
      console.error(`Failed to save ${field}`, err);
    }
  };

  return (
    <div className="detail-panel">
      {/* Type selector */}
      <div className="detail-field">
        <label className="detail-label">Тип</label>
        <TypeSelect value={balloon.type} onSave={v => save('type', v)} />
      </div>

      {/* Drawing reference (text) */}
      <DetailField
        label="Надпись на чертеже"
        value={balloon.text}
        placeholder="Текст обозначения"
        onSave={v => save('text', v)}
      />

      {/* Type-specific fields */}
      {fields.map(f => (
        <DetailField
          key={`${balloon.id}-${f.key}`}
          label={f.label}
          value={['units', 'char_designator', 'inspection_tool', 'process'].includes(f.key) ? tr(getFieldValue(f.key)) : getFieldValue(f.key)}
          placeholder={f.placeholder}
          onSave={v => save(f.key, ['units', 'char_designator', 'inspection_tool', 'process'].includes(f.key) ? original(v) : v)}
        />
      ))}
    </div>
  );
}

// ── P22: Styled in-app confirmation dialog (replaces window.confirm) ───────────
function ConfirmDialog({ balloon, onConfirm, onCancel }) {
  if (!balloon) return null;
  return (
    <div className="confirm-overlay" onClick={onCancel}>
      <div
        className="confirm-dialog glass-panel"
        onClick={e => e.stopPropagation()}
        id="confirm-delete-dialog"
      >
        <div className="confirm-icon">
          <AlertTriangle size={24} color="#ef4444" />
        </div>
        <p className="confirm-title">Удалить метку №{balloon.balloon_no}?</p>
        <p className="confirm-body">
          Обозначение&nbsp;
          <strong>"{balloon.text}"</strong> будет удалено с чертежа.
        </p>
        <div className="confirm-actions">
          <button
            id="confirm-delete-cancel"
            className="btn-secondary"
            onClick={onCancel}
          >
            Отмена
          </button>
          <button
            id="confirm-delete-ok"
            className="btn-danger"
            onClick={onConfirm}
          >
            Удалить
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function BalloonList({
  balloons,
  selectedBalloonId,
  setSelectedBalloonId,
  selectedForExport,
  toggleSelectForExport,
  selectAllForExport,
  deselectAllForExport,
  onExportSelected,
  onUpdate,
  onDelete,
  onClose,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [confirmBalloon, setConfirmBalloon] = useState(null);

  // Auto-expand and scroll-to when selection changes (e.g. user clicked on canvas)
  useEffect(() => {
    if (!selectedBalloonId) return;
    setExpandedId(selectedBalloonId);
    // Scroll the card into view
    const card = document.getElementById(`balloon-row-${selectedBalloonId}`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedBalloonId]);

  const toggleExpand = (id) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  const handleRowClick = (id) => {
    setSelectedBalloonId(id === selectedBalloonId ? null : id);
    toggleExpand(id);
  };

  // P22 fix: show styled dialog instead of window.confirm
  const handleDeleteClick = (e, balloon) => {
    e.stopPropagation();
    setConfirmBalloon(balloon);
  };

  const confirmDelete = async () => {
    const balloon = confirmBalloon;
    setConfirmBalloon(null);
    try {
      await axios.delete(`${API}/balloons/${balloon.id}`);
      onDelete(balloon.id);
      if (selectedBalloonId === balloon.id) setSelectedBalloonId(null);
      if (expandedId === balloon.id) setExpandedId(null);
    } catch (err) {
      console.error('Failed to delete balloon', err);
    }
  };

  const sorted = [...balloons].sort((a, b) => a.balloon_no - b.balloon_no);

  const pageSelectedCount = balloons.filter(b => selectedForExport?.has?.(b.id)).length;
  const isAllSelected = balloons.length > 0 && pageSelectedCount === balloons.length;
  const isIndeterminate = pageSelectedCount > 0 && pageSelectedCount < balloons.length;

  return (
    <aside className="balloon-sidebar glass-panel">
      {/* P22: styled confirm dialog */}
      <ConfirmDialog
        balloon={confirmBalloon}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmBalloon(null)}
      />

      <div className="sidebar-header">
        <div className="sidebar-header-top">
          <div className="sidebar-header-left">
            <h2 className="sidebar-title">Обозначения</h2>
            <span className="balloon-count">{balloons.length} шт.</span>
          </div>
          {onClose && (
            <button
              className="sidebar-close-btn"
              onClick={onClose}
              title="Закрыть список"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {balloons.length > 0 && (
          <div className="sidebar-selection-bar">
            <label className="select-all-label" title="Выбрать все обозначения на листе или снять выбор">
              <input
                type="checkbox"
                className="custom-checkbox"
                checked={isAllSelected}
                ref={el => { if (el) el.indeterminate = isIndeterminate; }}
                onChange={() => {
                  if (isAllSelected) {
                    deselectAllForExport();
                  } else {
                    selectAllForExport();
                  }
                }}
              />
              <span>Выбрать все</span>
            </label>

            {selectedForExport?.size > 0 && (
              <div className="selection-actions">
                <span className="selection-badge">
                  {selectedForExport.size} выбрано
                </span>
                <button
                  className="clear-selection-btn"
                  onClick={deselectAllForExport}
                  title="Снять выделение"
                >
                  Снять
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedForExport?.size > 0 && onExportSelected && (
        <div className="quick-export-strip">
          <div className="quick-export-info">
            <CheckSquare size={13} className="text-success" />
            <span><strong>{selectedForExport.size}</strong> выбрано</span>
          </div>
          <button
            className="btn-quick-export"
            onClick={onExportSelected}
            title="Сохранить выбранные записи в Excel (.xlsx)"
          >
            <Download size={13} /> Выбранное
          </button>
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="sidebar-empty">
          <p>На этом листе обозначения не найдены.</p>
          <p className="muted-text">Нажмите «Добавить метку», затем щёлкните по чертежу.</p>
        </div>
      ) : (
        <div className="balloon-list-wrap">
          {sorted.map(b => {
            const isSelected = b.id === selectedBalloonId;
            const isExpanded = b.id === expandedId;
            const isExportChecked = selectedForExport ? selectedForExport.has(b.id) : false;

            return (
              <div
                key={b.id}
                id={`balloon-row-${b.id}`}
                className={`balloon-card ${isSelected ? 'balloon-card--selected' : ''} ${isExportChecked ? 'balloon-card--export-selected' : ''}`}
              >
                {/* ── Summary row ── */}
                <div
                  className="balloon-summary"
                  onClick={() => handleRowClick(b.id)}
                >
                  <div
                    className="summary-select"
                    onClick={e => e.stopPropagation()}
                    title="Выбрать запись для экспорта в Excel"
                  >
                    <input
                      type="checkbox"
                      className="custom-checkbox balloon-row-checkbox"
                      checked={isExportChecked}
                      onChange={() => toggleSelectForExport && toggleSelectForExport(b.id)}
                    />
                  </div>

                  <span className="balloon-badge" style={{ background: TYPE_COLORS[b.type] || '#6b7280' }}>
                    {b.balloon_no}
                  </span>

                  <div className="summary-info">
                    <span className="summary-text" title={b.text}>
                      {b.text}
                      {b.nominal_value && (
                        <span
                          className="summary-units-tag"
                          style={{
                            marginLeft: '6px',
                            fontSize: '11px',
                            color: '#94a3b8',
                            background: 'rgba(255, 255, 255, 0.08)',
                            padding: '1px 5px',
                            borderRadius: '4px',
                            fontWeight: 500,
                          }}
                        >
                          {b.nominal_value} {tr(b.units || (b.text?.includes('°') ? '°' : (b.type === 'Surface Finish' ? 'µm' : 'mm')))}
                        </span>
                      )}
                      {b.upper_limit && b.lower_limit && (
                        <span
                          className="summary-limits-tag"
                          style={{
                            marginLeft: '5px',
                            fontSize: '10px',
                            color: '#34d399',
                            background: 'rgba(16, 185, 129, 0.12)',
                            padding: '1px 4px',
                            borderRadius: '3px',
                            fontFamily: 'monospace',
                          }}
                          title={`Пределы: от ${b.lower_limit} до ${b.upper_limit}`}
                        >
                          [{b.lower_limit}..{b.upper_limit}]
                        </span>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                      {b.char_designator && b.char_designator !== 'Standard' && (
                        <span
                          style={{
                            fontSize: '10px',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            fontWeight: 600,
                            background: b.char_designator === 'Critical' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(59, 130, 246, 0.2)',
                            color: b.char_designator === 'Critical' ? '#f87171' : '#60a5fa',
                          }}
                        >
                          {tr(b.char_designator)}
                        </span>
                      )}
                      <span
                        className="type-chip"
                        style={{ background: TYPE_COLORS[b.type] || '#6b7280' }}
                      >
                        {tr(b.type)}
                      </span>
                    </div>
                  </div>

                  <div className="summary-actions">
                    <button
                      id={`delete-balloon-${b.id}`}
                      className="delete-btn"
                      onClick={e => handleDeleteClick(e, b)}
                      title="Удалить"
                    >
                      <Trash2 size={13} />
                    </button>
                    <span className="expand-icon">
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </span>
                  </div>
                </div>

                {/* ── Expanded detail panel ── */}
                {isExpanded && (
                  <DetailPanel balloon={b} onUpdate={onUpdate} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
