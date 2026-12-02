import { CheckSquare, Cpu, Download, Loader2, PencilLine, Upload, PanelRightClose, PanelRightOpen } from 'lucide-react';

const ZOOM_OPTIONS = [10, 15, 25, 50, 75, 100, 125, 150, 200, 300];

export default function Toolbar({
  documentId,
  mode,
  setMode,
  zoom,
  setZoom,
  onNewUpload,
  onExportAll,
  onExportSelected,
  selectedCount = 0,
  exporting = false,
  sidebarOpen = true,
  onToggleSidebar,
}) {
  const currentZoomPercent = Math.round(zoom * 100);

  const handleZoomChange = (e) => {
    const val = Number(e.target.value);
    if (!isNaN(val)) {
      setZoom(val / 100);
    }
  };

  return (
    <header className="toolbar glass-panel">
      <div className="toolbar-brand">
        <div className="logo-mark-sm">
          Чертёж<span className="logo-accent">Контроль</span>
        </div>
      </div>

      <div className="toolbar-actions">
        {/* Zoom controls */}
        <div className="zoom-controls">
          <button
            className="zoom-btn"
            onClick={() => setZoom(z => Math.max(0.1, parseFloat((z - 0.25).toFixed(2))))}
            disabled={zoom <= 0.1}
            title="Уменьшить масштаб"
          >
            -
          </button>
          <div className="zoom-select-wrapper">
            <select
              className="zoom-select"
              value={currentZoomPercent}
              onChange={handleZoomChange}
              title="Масштаб чертежа"
            >
              {!ZOOM_OPTIONS.includes(currentZoomPercent) && (
                <option value={currentZoomPercent}>{currentZoomPercent}%</option>
              )}
              {ZOOM_OPTIONS.map((val) => (
                <option key={val} value={val}>
                  {val}%
                </option>
              ))}
            </select>
          </div>
          <button
            className="zoom-btn"
            onClick={() => setZoom(z => Math.min(3.0, parseFloat((z + 0.25).toFixed(2))))}
            disabled={zoom >= 3.0}
            title="Увеличить масштаб"
          >
            +
          </button>
        </div>

        {/* Mode toggle */}
        <div className="mode-toggle">
          <button
            id="btn-auto-mode"
            className={`mode-btn ${mode === 'auto' ? 'mode-btn--active' : ''}`}
            onClick={() => setMode('auto')}
            title="Просмотр и редактирование найденных меток"
          >
            <Cpu size={15} />
            Просмотр
          </button>
          <button
            id="btn-manual-mode"
            className={`mode-btn ${mode === 'manual' ? 'mode-btn--active' : ''}`}
            onClick={() => setMode('manual')}
            title="Добавление меток щелчком по чертежу"
          >
            <PencilLine size={15} />
            Добавить метку
          </button>
        </div>

        {/* Excel Export Controls — Both All and Selected Options */}
        <div className="export-controls-group">
          <button
            id="btn-export-all"
            className="toolbar-btn btn-success"
            onClick={onExportAll}
            disabled={!documentId || exporting}
            title="Сохранить все записи в Excel"
          >
            {exporting ? (
              <>
                <Loader2 size={15} className="spin" />
                Сохраняем…
              </>
            ) : (
              <>
                <Download size={15} />
                Всё в Excel
              </>
            )}
          </button>

          <button
            id="btn-export-selected"
            className={`toolbar-btn ${selectedCount > 0 ? 'btn-export-selected' : 'btn-secondary btn-export-disabled'}`}
            onClick={onExportSelected}
            disabled={!documentId || exporting || selectedCount === 0}
            title={
              selectedCount > 0
                ? `Сохранить выбранные записи (${selectedCount}) в Excel`
                : 'Отметьте записи справа или щёлкните по метке с Shift'
            }
          >
            <CheckSquare size={15} />
            Выбранное {selectedCount > 0 ? `(${selectedCount})` : ''}
          </button>
        </div>

        <button
          id="btn-new-upload"
          className="toolbar-btn btn-secondary"
          onClick={onNewUpload}
          title="Открыть другой PDF"
        >
          <Upload size={15} />
          Открыть PDF
        </button>

        {onToggleSidebar && (
          <button
            id="btn-toggle-sidebar"
            className={`toolbar-btn ${sidebarOpen ? 'btn-secondary btn-sidebar-active' : 'btn-primary'}`}
            onClick={onToggleSidebar}
            title={sidebarOpen ? "Скрыть список обозначений" : "Показать список обозначений"}
          >
            {sidebarOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
            <span>{sidebarOpen ? "Скрыть список" : "Показать список"}</span>
          </button>
        )}
      </div>
    </header>
  );
}
