import unittest
from decimal import Decimal
from catalog import parse_dimensions, matches_dimensions, extracted_dimensions

class CatalogTests(unittest.TestCase):
    def test_decimals_and_duplicate_values(self):
        self.assertEqual(parse_dimensions('50 100; 12,5; 50.00'), ['50','100','12.5'])

    def test_exact_matching_is_not_substring(self):
        self.assertFalse(matches_dimensions(['120'], ['20'], Decimal('0')))
        self.assertFalse(matches_dimensions(['20'], ['20','50'], Decimal('0')))

    def test_tolerance_is_inclusive(self):
        self.assertTrue(matches_dimensions(['19.9','50.1'], ['20','50'], Decimal('.1')))
        self.assertFalse(matches_dimensions(['19.89'], ['20'], Decimal('.1')))

    def test_rejects_bad_dimensions(self):
        for value in ('abc', '50x100', '-1', 'NaN'):
            with self.assertRaises(ValueError):
                parse_dimensions(value)

    def test_excludes_angles_and_notes(self):
        data=[{'type':'Dimension','nominal_value':'50','units':'mm'},
              {'type':'Angle','nominal_value':'90','units':'°'},
              {'type':'Note','nominal_value':'100'},
              {'type':'Dimension','nominal_value':'2','units':'in'}]
        self.assertEqual(extracted_dimensions(data), ['50'])

if __name__ == '__main__': unittest.main()
