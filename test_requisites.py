import sqlite3
import tempfile
import unittest
from pathlib import Path
from core import Catalog, filter_requisites


class RequisiteTests(unittest.TestCase):
    def test_filters_identifiers_and_all_results(self):
        rows = [dict(id=i, title='Фланец', designation=f'АБ.001.00{i}',
                     material='Сталь 45', developer='Иванов' if i == 1 else 'Петров',
                     drawing_date='2026-10-27', sheet='1') for i in range(4)]
        self.assertEqual(len(filter_requisites(rows, {'designation': 'аб.001'})), 4)
        self.assertEqual([r['id'] for r in filter_requisites(rows, {'material': 'сталь 45', 'developer': 'иванов'})], [1])
        self.assertEqual([r['id'] for r in filter_requisites(rows, {'designation': 'АБ.001.001'}, True)], [1])
        self.assertEqual(filter_requisites(rows, {'designation': 'АБ.001'}, True), [])
        self.assertEqual(filter_requisites(rows, {'designation': '999'}), [])
        self.assertEqual(filter_requisites(rows, {'designation': "' OR 1=1 --"}), [])
        self.assertEqual(len(filter_requisites(rows, {'drawing_date': '2026-10'})), 4)
        self.assertEqual(filter_requisites(rows, {'developer': '  '}), rows)
        self.assertEqual(filter_requisites(rows, {'revision': 'А'}), [])

    def test_migration_persistence_and_preservation(self):
        with tempfile.TemporaryDirectory() as folder:
            with sqlite3.connect(Path(folder) / 'catalog.sqlite3') as db:
                db.execute("CREATE TABLE drawings (id INTEGER PRIMARY KEY, digest TEXT UNIQUE, title TEXT NOT NULL, filename TEXT NOT NULL, text TEXT DEFAULT '', notes TEXT DEFAULT '', dimensions TEXT DEFAULT '', status TEXT DEFAULT '')")
                db.execute("INSERT INTO drawings(id,digest,title,filename) VALUES(1,'hash','Вал','file.png')")
            db.close()
            catalog = Catalog(folder)
            catalog.save(1, 'Вал', '25', '', '', True, {'designation': ' АБ.001.002 ', 'developer': 'Петров'})
            catalog.save(1, 'Вал', '30', 'Правка', '', False)
            catalog = Catalog(folder)
            row = catalog.rows()[0]
            self.assertEqual(row['designation'], 'АБ.001.002')
            self.assertEqual(row['developer'], 'Петров')
            self.assertEqual(row['dimensions'], '30')
            self.assertEqual(row['filename'], 'file.png')
            catalog.save(1, 'Вал', '30', '', '', False, {'designation': ''})
            self.assertEqual(catalog.rows()[0]['designation'], '')


if __name__ == '__main__':
    unittest.main()
