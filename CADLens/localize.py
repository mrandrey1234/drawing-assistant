from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
terms = {
 'Dimension':'Размер','Linear':'Линейный размер','Diameter':'Диаметр','Radius':'Радиус','Chamfer':'Фаска','Thread':'Резьба','Angle':'Угол','Tolerance':'Допуск','Surface Finish':'Шероховатость','GD&T':'Геометрический допуск','Note':'Примечание','balloon':'Метка',
 'Standard':'Обычный','Critical':'Критический','Major':'Важный','Reference':'Справочный','Basic':'Базовый',
 'mm':'мм','µm':'мкм','in':'дюйм',
 'Digital Vernier Caliper / Height Gauge':'Штангенциркуль / штангенрейсмас','Radius Gauge / Optical Comparator':'Радиусный шаблон / проектор','Bevel Protractor / Optical Comparator':'Угломер / проектор','Thread Plug / Ring Gauge':'Резьбовой калибр','Bore Gauge / Outside Micrometer':'Нутромер / микрометр','Surface Roughness Tester (Profilometer)':'Профилометр','CMM':'Координатно-измерительная машина','Digital Micrometer / Height Gauge':'Микрометр / штангенрейсмас','Visual Inspection':'Визуальный контроль','CHAMFER':'Фаска','THREAD':'Резьба'
}
(ROOT/'frontend/src/terms.json').write_text(json.dumps(terms,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'frontend/src/i18n.js').write_text("import terms from './terms.json';\nexport const tr = value => terms[value] ?? value;\nexport const original = value => Object.entries(terms).find(([, v]) => v === value)?.[0] ?? value;\n",encoding='utf-8')

replacements = {
'Please upload a valid PDF file.':'Выберите файл чертежа в формате PDF.',
'Upload failed. Is the backend running?':'Не удалось загрузить файл. Проверьте, запущена ли программа.',
'Please select at least one balloon using the checkboxes in the sidebar.':'Отметьте хотя бы одну запись в списке справа.',
'<span>CAD</span><span className="logo-accent">Lens</span>':'<span>Чертёж</span><span className="logo-accent">Контроль</span>',
'CAD<span className="logo-accent">Lens</span>':'Чертёж<span className="logo-accent">Контроль</span>',
'AI-powered CAD drawing annotation — detect, label & export balloons instantly.':'Размеры на чертеже — от распознавания до таблицы контроля.',
'Processing your drawing…':'Обрабатываем чертёж…','Running OCR & annotation detection':'Находим надписи и расставляем метки',
'Drop your PDF here':'Перетащите чертёж сюда','or click to browse — PDF only':'или нажмите, чтобы выбрать PDF',
"title: 'Smart OCR', desc: 'Full-page pytesseract extracts all text & coordinates'":"title: 'Распознавание', desc: 'Загрузите PDF и получите найденные обозначения'",
"title: 'CV Detection', desc: 'HoughLines + contour analysis finds dimensions & GD&T'":"title: 'Проверка размеров', desc: 'Сверяйте метки с чертежом и исправляйте значения'",
"title: 'Excel Export', desc: 'One-click export with formatted annotation table'":"title: 'Таблица контроля', desc: 'Сохраните все записи или выбранные строки в Excel'",
'← Prev':'← Назад','Next →':'Далее →','Page {currentPage} / {pageCount}':'Лист {currentPage} из {pageCount}',
'Zoom Out (min 25%)':'Уменьшить масштаб','Zoom In (max 300%)':'Увеличить масштаб','Select Zoom Percentage':'Масштаб чертежа',
'Auto mode — detection only':'Просмотр и редактирование найденных меток','Manual mode — click to place balloons':'Добавление меток щелчком по чертежу',
'Export all balloons in drawing to Excel':'Сохранить все записи в Excel','Exporting...':'Сохраняем…','Export All':'Всё в Excel',
'Export ${selectedCount} selected balloon(s) to Excel':'Сохранить выбранные записи (${selectedCount}) в Excel',
'Select balloons in sidebar or with Shift-click to export':'Отметьте записи справа или щёлкните по метке с Shift',
'Export Selected':'Выбранное','Upload a new PDF':'Открыть другой PDF','New PDF':'Открыть PDF',
'Hide Detected Balloons Sidebar':'Скрыть список обозначений','Show Detected Balloons Sidebar':'Показать список обозначений','Hide Sidebar':'Скрыть список','Show Sidebar':'Показать список',
'Drawing Reference':'Надпись на чертеже','Annotation text from drawing':'Текст обозначения',
'Delete Balloon #':'Удалить метку №','This will permanently remove annotation&nbsp;':'Обозначение&nbsp;',
' from this drawing.':' будет удалено с чертежа.',
'Annotations':'Обозначения','Close sidebar':'Закрыть список','Select or deselect all balloons on this page':'Выбрать все обозначения на листе или снять выбор','Select All':'Выбрать все','Clear selection':'Снять выделение',
'Export selected balloons to Excel (.xlsx)':'Сохранить выбранные записи в Excel (.xlsx)',
'No annotations detected on this page.':'На этом листе обозначения не найдены.',
'Switch to Manual mode and click to add balloons.':'Нажмите «Добавить метку», затем щёлкните по чертежу.',
'Select balloon for Excel export':'Выбрать запись для экспорта в Excel',
'Limits: ${b.lower_limit} to ${b.upper_limit}':'Пределы: от ${b.lower_limit} до ${b.upper_limit}',
'Upload a PDF to start annotating':'Загрузите PDF, чтобы начать работу','alt={`Page ${currentPage}`}':'alt={`Лист ${currentPage}`}',
}
labels={'Nominal Value':'Номинальный размер','Units':'Единицы','Upper Tolerance':'Верхнее отклонение','Lower Tolerance':'Нижнее отклонение','Upper Limit (Max)':'Верхний предел','Lower Limit (Min)':'Нижний предел','Quantity / Count':'Количество','Classification':'Категория','Inspection Tool':'Средство контроля','Surface Finish':'Шероховатость','Process / Feature':'Операция / элемент','Description':'Описание','Remarks':'Примечания','Applies To':'Относится к','Ra / Rz Value':'Значение Ra / Rz','Process':'Операция','Surface Area':'Поверхность','Tolerance Zone':'Поле допуска','Datum Reference':'Базы','Feature':'Элемент','Quantity':'Количество','Material':'Материал'}
placeholders={'e.g. mm, °, in':'Например: мм, °, дюйм','e.g. mm, °':'Например: мм, °','e.g. mm':'Например: мм','e.g. µm':'Например: мкм','Standard, Critical, Reference, Basic':'Обычный, критический, справочный','Critical, Major, Standard':'Критический, важный, обычный','e.g. Caliper, Micrometer, CMM':'Штангенциркуль, микрометр, КИМ','e.g. Micrometer, Height Gauge':'Микрометр, штангенрейсмас','e.g. Drilling, Turning':'Например: сверление, точение','e.g. Grinding, Milling':'Например: шлифование, фрезерование','Feature description':'Описание элемента','Additional notes':'Дополнительные примечания','Feature this tolerance applies to':'Элемент, к которому относится допуск','Profilometer / Roughness Tester':'Профилометр','Which surface':'Укажите поверхность','CMM / Dial Indicator':'КИМ / индикатор','Controlled feature':'Контролируемый элемент','e.g. 62 Nos.':'Например: 62 шт.','e.g. C45 Steel':'Например: сталь 45','Expanded note text':'Полный текст примечания','What this balloon references':'К чему относится метка'}
for p in (ROOT/'frontend/src').rglob('*.jsx'):
    s=p.read_text(encoding='utf-8')
    for a,b in replacements.items(): s=s.replace(a,b)
    for a,b in labels.items(): s=s.replace("label: '"+a+"'","label: '"+b+"'")
    for a,b in placeholders.items(): s=s.replace("placeholder: '"+a+"'","placeholder: '"+b+"'")
    s=s.replace("placeholder: 'e.g. ","placeholder: 'Например: ")
    for a,b in {'Auto':'Просмотр','Manual':'Добавить метку','Cancel':'Отмена','Delete':'Удалить','Clear':'Снять','Type':'Тип'}.items():
        s=re.sub(r'(?<=>)(\s*)'+a+r'(\s*)(?=<)',lambda m:m[1]+b+m[2],s)
    s=s.replace('title="Delete"','title="Удалить"').replace('} items','} шт.').replace('} selected','} выбрано').replace('</strong> selected','</strong> выбрано')
    if p.name=='BalloonList.jsx':
        s="import { tr, original } from '../i18n';\n"+s
        s=s.replace('{t}</option>','{tr(t)}</option>').replace('{b.type}','{tr(b.type)}').replace('{b.char_designator}','{tr(b.char_designator)}')
        s=s.replace('value={getFieldValue(f.key)}',"value={['units', 'char_designator', 'inspection_tool', 'process'].includes(f.key) ? tr(getFieldValue(f.key)) : getFieldValue(f.key)}")
        s=s.replace('onSave={v => save(f.key, v)}',"onSave={v => save(f.key, ['units', 'char_designator', 'inspection_tool', 'process'].includes(f.key) ? original(v) : v)}")
        s=s.replace("{b.units || (b.text?.includes('°') ? '°' : (b.type === 'Surface Finish' ? 'µm' : 'mm'))}","{tr(b.units || (b.text?.includes('°') ? '°' : (b.type === 'Surface Finish' ? 'µm' : 'mm')))}")
    if p.name=='Toolbar.jsx':
        s=s.replace('[25, 50,','[10, 15, 25, 50,').replace('Math.max(0.25,','Math.max(0.1,').replace('zoom <= 0.25','zoom <= 0.1')
    if p.name=='App.jsx':
        s=s.replace('setView(\'annotate\');',"setZoom(0.25);\n      setView('annotate');")
        s=s.replace('balloons_${documentId}', 'razmery_${documentId}')
    p.write_text(s,encoding='utf-8')

p=ROOT/'frontend/index.html'; s=p.read_text(encoding='utf-8').replace('lang="en"','lang="ru"').replace('<title>CADLens</title>','<title>ЧертёжКонтроль</title>');p.write_text(s,encoding='utf-8')
p=ROOT/'frontend/src/App.css';s=p.read_text(encoding='utf-8');s=re.sub(r"@import url\([^\n]+\);\n",'',s);p.write_text(s,encoding='utf-8')

p=ROOT/'backend/exporter.py';s=p.read_text(encoding='utf-8')
headers=['№ метки','Надпись на чертеже','Тип','Номинальный размер','Верхнее отклонение','Нижнее отклонение','Верхний предел','Нижний предел','Единицы','Количество','Категория','Средство контроля','Шероховатость','Операция','Базы','Поле допуска','Материал','№ листа','Примечания']
s=re.sub(r'HEADERS = \[.*?\]', 'HEADERS = '+repr(headers),s,flags=re.S)
s=s.replace('"Characteristic Inspection"','"Контроль размеров"')
s=s.replace('from pathlib import Path','from pathlib import Path\nimport json\nTERMS = json.loads((Path(__file__).resolve().parents[1] / "frontend/src/terms.json").read_text(encoding="utf-8"))')
s=s.replace('cell = ws.cell(row=row_idx, column=col_idx, value=value)','if col_idx in (3, 9, 11, 12, 14):\n                value = TERMS.get(value, value)\n            cell = ws.cell(row=row_idx, column=col_idx, value=value)')
p.write_text(s,encoding='utf-8')

p=ROOT/'backend/main.py';s=p.read_text(encoding='utf-8')
errors={'Only PDF files are accepted.':'Поддерживаются только файлы PDF.','PDF conversion failed:':'Не удалось прочитать PDF:','OCR failed on page {page_no}:':'Ошибка распознавания на листе {page_no}:','Document not found.':'Документ не найден.','Page image not found.':'Изображение листа не найдено.','No fields to update.':'Нет изменений для сохранения.','Balloon not found.':'Метка не найдена.','No balloons found matching export criteria.':'Нет записей для экспорта.','No valid balloon IDs provided.':'Не выбраны записи для экспорта.','No selected balloons found.':'Выбранные записи не найдены.','No stored images found for this document.':'Изображения документа не найдены.'}
for a,b in errors.items():s=s.replace(a,b)
p.write_text(s,encoding='utf-8')
