import importlib.util
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True
module = Path(__file__).resolve().parents[1] / 'scripts' / 'prepare-family-dump.py'
spec = importlib.util.spec_from_file_location('prepare_family_dump', module)
dump = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dump)


class ArticleIntro(unittest.TestCase):
    def test_infobox_list_is_not_the_intro(self):
        text = """{{농구 선수 정보
| 이름 = 마이클 조던
| 수상 =
*NCAA 수상 기록 (1984)
*국제 대회 기록
}}
'''마이클 조던'''은 미국의 [[농구]] 선수다."""
        self.assertEqual(dump.article_text(text)[0], '마이클 조던은 미국의 농구 선수다.')

    def test_nested_templates_comments_tables_and_media(self):
        text = """<!-- 분류 도구 안내
여기에 출처를 입력해 주세요.
-->
{{외부 정보
| 인물 = {{대표 이름
다른 언어의 인물 이름
}}
}}
{| class="wikitable"
대회 연도와 순위
|}
[[File:sample.jpg|thumb|사진 설명.]]
'''피아노'''는 [[건반 악기]]의 일종이다."""
        self.assertEqual(dump.article_text(text)[0], '피아노는 건반 악기의 일종이다.')

    def test_links_are_still_counted_in_prose(self):
        lead, context = dump.article_text("'''농구'''의 경기에서 [[농구공]]을 사용한다.\n[[농구공]]으로 연습할 수 있다.")
        self.assertEqual(lead, '농구의 경기에서 농구공을 사용한다.')
        self.assertIn(['농구공', 2, 2], context)


if __name__ == '__main__':
    unittest.main()
