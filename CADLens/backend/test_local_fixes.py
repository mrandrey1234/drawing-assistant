import unittest
from unittest.mock import patch
import numpy as np
import detector

class OCRRegressionTests(unittest.TestCase):
    def test_scanned_dimension_has_parsed_fields(self):
        token = {'text': 'R12', 'x': 200, 'w': 60, 'cy': 200, 'conf': 95, 'feat_x': 200, 'feat_y': 200}
        with patch.object(detector, '_ocr_full_page', return_value=[token]):
            result = detector.detect_annotations(np.full((600, 800, 3), 255, dtype=np.uint8))
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]['nominal_value'], '12')

    def test_engine_failure_is_not_an_empty_success(self):
        with patch.object(detector, '_ocr_full_page', side_effect=RuntimeError('test OCR failure')):
            with self.assertRaisesRegex(RuntimeError, 'test OCR failure'):
                detector.detect_annotations(np.full((600, 800, 3), 255, dtype=np.uint8))

if __name__ == '__main__':
    unittest.main()
