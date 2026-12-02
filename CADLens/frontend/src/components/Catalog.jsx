import { useEffect, useState } from 'react';
import axios from 'axios';
import { API } from '../api';

export function CatalogCard({ documentId, balloons, recognizer = 'paddleocr' }) {
  const [name, setName] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [hasReference, setHasReference] = useState(false);
  const [verified, setVerified] = useState(false);
  const [comparing, setComparing] = useState(false);
  useEffect(() => {
    let active = true;
    setReady(false); setError(''); setStatus('Загружаем карточку…');
    axios.get(`${API}/document/${documentId}`).then(({data}) => {
      if (!active) return;
      setName(data.catalog_name || data.filename);
      setDimensions((data.search_dimensions || []).join(' ; '));
      setNotes(data.catalog_notes || '');
      setVerified(Boolean(data.catalog_verified));
      setHasReference(Boolean(data.catalog_saved && data.catalog_verified && data.catalog_dimensions?.length));
      setStatus(data.catalog_saved ? 'Карточка сохранена в каталоге' : 'Проверьте размеры и сохраните карточку');
      setReady(true);
    }).catch(() => { if (active) {setError('Не удалось загрузить карточку. Откройте чертёж повторно.'); setStatus('');} });
    return () => {active = false;};
  }, [documentId]);
  const changed = setter => event => {setter(event.target.value); if (setter === setDimensions) {setHasReference(false); setVerified(false);} setStatus('Есть несохранённые изменения'); setError('');};
  const fromMarks = () => {
    const values = balloons.filter(b => ['Dimension','Linear','Diameter','Radius','Thread'].includes(b.type) && ['', 'mm', 'мм'].includes(b.units || '') && /^\d+(?:[.,]\d+)?$/.test(b.nominal_value || '')).map(b => String(Number(b.nominal_value.replace(',', '.'))));
    setDimensions([...new Set(values)].join(' ; '));
    setVerified(false); setHasReference(false);
    setStatus('Размеры взяты из меток — сохраните карточку');
  };
  const save = async event => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const {data} = await axios.put(`${API}/catalog/${documentId}`, {name, dimensions, notes, verified});
      setName(data.name); setDimensions(data.dimensions.join(' ; ')); setNotes(data.notes);
      setVerified(data.verified); setHasReference(data.verified && data.dimensions.length > 0);
      setStatus(data.verified && data.dimensions.length ? 'Проверенный эталон сохранён — можно сравнить модели' : 'Сохранено — чертёж доступен во вкладке «Поиск»');
    } catch (e) {setError(typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'Не удалось сохранить карточку. Попробуйте ещё раз.');}
    finally {setBusy(false);}
  };
  const compare = async () => {
    if (!hasReference || comparing) return;
    setComparing(true); setError(''); setStatus('Сравниваю Qwen3-VL и PaddleOCR с ручным эталоном…');
    try {
      await axios.post(`${API}/history/compare/${documentId}`);
      setStatus('Сравнение сохранено во вкладке «История»');
    } catch (e) {setError(typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'Не удалось сравнить модели.'); setStatus('');}
    finally {setComparing(false);}
  };
  return <details className="catalog-card-panel">
    <summary>Размеры и сохранение <span>Записаны размеры: {recognizer === 'qwen_local' ? 'Qwen3-VL · 2B' : recognizer === 'paddleocr' ? 'PaddleOCR · PP-OCRv5' : 'ранее распознанная модель'}</span></summary>
    <form onSubmit={save} className="catalog-card-form">
      <label>Название чертежа<input value={name} onChange={changed(setName)} required maxLength={250} disabled={!ready || busy}/></label>
      <label className="catalog-wide">Размеры для поиска, мм<input value={dimensions} onChange={changed(setDimensions)} placeholder="Например: 50 ; 100 ; 150 ; 12,5" maxLength={4000} disabled={!ready || busy}/></label>
      <p className="catalog-help catalog-wide">Разделяйте размеры пробелом или точкой с запятой. Дробные значения можно вводить через запятую. Этот список сохраняется отдельно от меток на чертеже.</p>
      <label className="catalog-wide">Примечание<input value={notes} onChange={changed(setNotes)} placeholder="Деталь, материал или другие сведения" maxLength={4000} disabled={!ready || busy}/></label>
      <label className="catalog-verify catalog-wide"><input type="checkbox" checked={verified} onChange={event=>{setVerified(event.target.checked);if(!event.target.checked)setHasReference(false);setStatus('Сохраните карточку, чтобы применить подтверждение');}} disabled={!ready || busy || comparing}/>Я сверил эти размеры с чертежом вручную; использовать их как эталон при расчёте точности.</label>
      <div className="catalog-actions catalog-wide"><button type="button" className="btn-secondary" onClick={fromMarks} disabled={!ready || busy || comparing}>Взять размеры из меток</button><button className="toolbar-btn btn-success" disabled={!ready || busy || comparing}>{busy ? 'Сохраняем…' : 'Сохранить в каталог'}</button><button type="button" className="btn-secondary" onClick={compare} disabled={!hasReference || busy || comparing}>{comparing ? 'Сравниваю модели…' : 'Сравнить модели'}</button><span role="status">{status}</span></div>
      <p className="catalog-help catalog-wide">Оценка доступна только после ручной сверки, установки флажка выше и сохранения. После изменения списка размеров подтверждение нужно поставить заново.</p>
      {error && <p role="alert" className="catalog-error catalog-wide">{error}</p>}
    </form>
  </details>;
}

export default function CatalogSearch({ onOpen }) {
  const [q,setQ] = useState(''); const [dimensions,setDimensions] = useState('');
  const [tolerance,setTolerance] = useState('0'); const [savedOnly,setSavedOnly] = useState(false);
  const [items,setItems] = useState([]); const [total,setTotal] = useState(0);
  const [busy,setBusy] = useState(false); const [error,setError] = useState('');
  const [offset,setOffset] = useState(0); const [opening,setOpening] = useState(null);
  const [applied,setApplied] = useState({q:'',dimensions:'',tolerance:'0',saved_only:false});
  useEffect(() => {
    let active = true;
    setBusy(true); setError('');
    axios.get(`${API}/catalog`, {params:{...applied, offset, limit:30}}).then(({data}) => {
      if(active){setItems(data.items);setTotal(data.total);}
    }).catch(e => {if(active){setItems([]);setTotal(0);setError(typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'Не удалось загрузить каталог.');}})
      .finally(() => {if(active)setBusy(false);});
    return () => {active = false;};
  },[applied,offset]);
  const submit = e => {e.preventDefault();setOffset(0);setApplied({q,dimensions,tolerance,saved_only:savedOnly});};
  const open = async id => {setOpening(id);setError('');try{await onOpen(id);}catch{setError('Не удалось открыть чертёж. Проверьте запуск приложения.');}finally{setOpening(null);}};
  return <main className="catalog-page">
    <div className="catalog-heading"><div><h1>Поиск чертежей</h1><p>Находите сохранённые детали по названию и размерам.</p></div><span className="catalog-total">Найдено: {total}</span></div>
    <form className="catalog-filters glass-panel" onSubmit={submit}>
      <label>Название или примечание<input value={q} onChange={e=>setQ(e.target.value)} placeholder="Например: пластина"/></label>
      <label>Нужные размеры, мм<input value={dimensions} onChange={e=>setDimensions(e.target.value)} placeholder="50 ; 100 ; 150"/></label>
      <label>Отклонение ±, мм<input value={tolerance} onChange={e=>setTolerance(e.target.value)} inputMode="decimal"/></label>
      <button className="toolbar-btn btn-success" disabled={busy}>{busy?'Ищем…':'Найти'}</button>
      <label className="catalog-check"><input type="checkbox" checked={savedOnly} onChange={e=>setSavedOnly(e.target.checked)}/>Только сохранённые карточки</label>
      <p className="catalog-help">Ищем все указанные размеры в одном чертеже. При отклонении 0 — точное совпадение: 20 не совпадает с 120. Название и размеры можно искать одновременно.</p>
    </form>
    {error && <p role="alert" className="catalog-error">{error}</p>}
    {!busy && !error && !items.length && <div className="catalog-empty"><h2>Чертежи не найдены</h2><p>Измените условия или загрузите чертёж и заполните «Размеры и сохранение».</p></div>}
    <div className="catalog-results" aria-busy={busy}>
      {items.map(item=><article key={item.document_id} className="catalog-result glass-panel">
        <img src={`${API}/document/${item.document_id}/image/1`} alt="Предпросмотр чертежа" loading="lazy"/>
        <div className="catalog-result-body"><span className={item.saved?'catalog-saved':'catalog-unchecked'}>{item.saved?'Карточка сохранена':'Размеры из распознавания'}</span><h2>{item.name}</h2><p className="catalog-filename">{item.filename} · Листов: {item.page_count}</p>
        <div className="dimension-chips">{item.dimensions.length ? item.dimensions.map(value=><span key={value}>{value.replace('.',',')} мм</span>) : <span>Размеры не указаны</span>}</div>
        {item.notes && <p>{item.notes}</p>}<button className="btn-secondary" onClick={()=>open(item.document_id)} disabled={opening!==null}>{opening===item.document_id?'Открываем…':'Открыть чертёж'}</button></div>
      </article>)}
    </div>
    {total>30 && <div className="catalog-pagination"><button className="btn-secondary" disabled={busy||offset===0} onClick={()=>setOffset(Math.max(0,offset-30))}>Назад</button><span>{offset+1}–{Math.min(offset+30,total)} из {total}</span><button className="btn-secondary" disabled={busy||offset+30>=total} onClick={()=>setOffset(offset+30)}>Далее</button></div>}
  </main>;
}
