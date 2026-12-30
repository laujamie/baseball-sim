import unittest

from managers import career_factors, career_grade


class CareerTests(unittest.TestCase):
    def test_rebuild_grace_and_deficit_cap(self):
        history = [(year, "A", 60, 162, 80, 0.4) for year in range(3)]
        self.assertAlmostEqual(career_factors(history, {})[0], -0.8)
        self.assertEqual(career_factors([(1, "A", 60, 162, 80, 0.5)], {})[0], -2 / 3)

    def test_improvement_uses_inherited_record_and_resets_after_gap(self):
        first = (1, "A", 65, 162, 65, 0.4)
        second = (2, "A", 90, 162, 90, 0.4)
        self.assertGreater(career_factors([first, second], {})[1], 0)
        self.assertEqual(career_factors([first, (4, *second[1:])], {})[1], 0)

    def test_title_and_peak_survive_a_losing_final_season(self):
        history = [(y, "A", 95, 162, 90, 0.4) for y in range(5)]
        extended = [*history, (5, "A", 60, 162, 70, 0.6)]
        self.assertEqual(
            career_factors(history, {})[3], career_factors(extended, {})[3]
        )
        self.assertGreater(
            career_factors(extended, {3: 5})[2], career_factors(extended, {3: 4})[2]
        )
        self.assertEqual(career_grade(extended, {3: 5}), "A")

    def test_multiple_winning_clubs_and_roster_expectations(self):
        first = (1, "A", 90, 162, 90, 0.5)
        same = career_factors([first, (2, "A", 90, 162, 90, 0.5)], {})
        other = career_factors([first, (2, "B", 90, 162, 98, 0.5)], {})
        self.assertGreater(other[4], same[4])
        self.assertLess(other[0], same[0])
        self.assertLess(other[2], same[2])

    def test_weaker_roster_can_avoid_penalty_without_earning_improvement(self):
        first = (1, "A", 95, 162, 95, 0.6)
        for wins in (60, 70):
            history = [first, (2, "A", wins, 162, 60, 0.59)]
            self.assertEqual(career_factors(history, {})[1], 0)
        history = [first, (2, "A", 55, 162, 60, 0.59)]
        self.assertLess(career_factors(history, {})[1], 0)

    def test_strong_title_run_still_needs_elite_results_for_a(self):
        for wins, grade in [(91, "B"), (92, "A")]:
            history = [(y, "A", wins, 162, 90, 0.4) for y in range(5)]
            self.assertEqual(career_grade(history, {3: 5}), grade)
