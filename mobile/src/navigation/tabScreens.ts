/**
 * The five tab roots, each inside its own error boundary (AppErrorBoundary
 * `withTabBoundary`). Shared by the JS and native tab bars so both get the
 * same containment: a render error in one tab shows the FR/HT recovery screen
 * in that tab only, with "Réessayer" and "Retour à l'accueil", and the other
 * tabs keep working. Wrapped once here so component identity is stable.
 *
 * P4 (2026-12-28): Mon école is the 5th tab; Profil left the bar and is a root
 * stack screen (ProfileStack, opened from the header avatar), still boxed.
 */
import { withTabBoundary } from '../components/AppErrorBoundary';
import DashboardScreen from '../screens/DashboardScreen';
import CoursesNavigator from './CoursesNavigator';
import ExamsNavigator from './ExamsNavigator';
import TriviaScreen from '../screens/TriviaScreen';
import MySchoolScreen from '../screens/MySchoolScreen';
import ProfileScreen from '../screens/ProfileScreen';

export const DashboardTab = withTabBoundary(DashboardScreen as any, 'Dashboard');
export const CoursesTab = withTabBoundary(CoursesNavigator as any, 'Courses');
export const ExamsTab = withTabBoundary(ExamsNavigator as any, 'Exams');
export const TriviaTab = withTabBoundary(TriviaScreen as any, 'Trivia');
export const SchoolTab = withTabBoundary(MySchoolScreen as any, 'School');
/** Root stack screen (not a tab any more). */
export const ProfileStack = withTabBoundary(ProfileScreen as any, 'Profile');
