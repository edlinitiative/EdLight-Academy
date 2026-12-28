import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ExamLandingScreen from '../screens/ExamLandingScreen';
import OtherExamsScreen from '../screens/OtherExamsScreen';
import ExamBrowserScreen from '../screens/ExamBrowserScreen';
import ExamOverviewScreen from '../screens/ExamOverviewScreen';
import ExamTakeScreen from '../screens/ExamTakeScreen';
import ExamResultsScreen from '../screens/ExamResultsScreen';
import ExamHistoryScreen from '../screens/ExamHistoryScreen';
import OfflinePacksScreen from '../screens/OfflinePacksScreen';
import QuizzesScreen from '../screens/QuizzesScreen';
import ExamBuilderScreen from '../screens/ExamBuilderScreen';
import ExamPreparationScreen from '../screens/ExamPreparationScreen';
import SubjectReadinessScreen from '../screens/SubjectReadinessScreen';
import DiagnosticScreen from '../screens/DiagnosticScreen';
import SavedQuestionsScreen from '../screens/SavedQuestionsScreen';
import BacBlancScreen from '../screens/BacBlancScreen';
import RevisionScreen from '../screens/RevisionScreen';
import type { PracticeHandoff } from '../utils/learningJourney';

/**
 * The 3rd tab's stack, for EVERY grade. Until TestFlight build 63, 7e–8e and
 * NS1–NS3 mounted a separate Quiz stack here instead, so those students never
 * saw ExamLanding at all. Quick practice now lives in this stack as `Quizzes`
 * (pushed over the landing, so back returns to it); the Courses stack keeps
 * its own `Quizzes` route for practice launched from a lesson.
 */
export type ExamsParamList = {
  ExamLanding: undefined;
  /** "Autres examens": every level's papers (the old landing's catalog half). */
  OtherExams: undefined;
  /**
   * Quick practice (QuizzesScreen). `handoff` is built with `practiceParams()`
   * (utils/learningJourney); `courseId` alone opens that course's chapters.
   */
  Quizzes: { courseId?: string; handoff?: PracticeHandoff } | undefined;
  /** `explicit`: the level was chosen on the landing switch — no grade curation. */
  ExamBrowser: { level: string; subject?: string; explicit?: boolean; track?: string; school?: string; /** Mon Bac › Annales: preselect one year. */ year?: string };
  /** Coursera-style exam landing: stats, structure, attempts, one clear CTA. */
  ExamOverview: { level: string; examId: string };
  /** `autostart` skips the in-screen intro (set when coming from ExamOverview
   *  or a resume card); a plain deep link still gets the intro. */
  ExamTake: { level: string; examId: string; autostart?: boolean; feedbackMode?: 'immediate' | 'end'; paperName?: string; /** 13pt grey line under the header title (Au Bac: the chapter). */ paperSub?: string;
    /** A Bac blanc sitting: wall-clock deadline, end-only feedback, no hints (utils/bacBlanc). */
    bacBlanc?: import('../utils/bacBlanc').BacBlancTakeParam };
  /** Bac blanc: the session hub (one paper per subject, 7 days), then its report. */
  BacBlanc: { sessionId?: string } | undefined;
  /** `session`: a practice run's result computed on the phone (utils/sessionSummary), shown compact. */
  ExamResults: { level: string; examId: string; session?: import('../utils/sessionSummary').SessionSummary; sessionTitle?: string; /** Guest: the answers, for a correction built on the phone. */ answers?: Record<string, unknown> };
  /** "Créer un examen": a one-off paper drawn from the real papers (utils/customExam). */
  ExamBuilder: { level?: string; track?: string; school?: string } | undefined;
  /** "Ma préparation": readiness per subject for the student's exam (Bac / 9e AF). */
  ExamPreparation: undefined;
  /** One subject's readiness over time and the papers behind it. */
  /** from 'courses': opened from Cours › Au Bac par matière (back returns there). */
  SubjectReadiness: { subject: string; from?: 'courses' };
  /** "Mesurer mon niveau": builds the 20-question diagnostic, then replaces itself with ExamTake. */
  Diagnostic: { exam?: string | null } | undefined;
  /** "Mes résultats" — every submitted exam, newest first. */
  ExamHistory: undefined;
  /** "Hors ligne": downloadable exam and practice packs, storage management. */
  OfflinePacks: { kind?: 'exam' | 'practice'; level?: string } | undefined;
  /** "À revoir": questions saved from the question screen's bookmark. */
  SavedQuestions: undefined;
  /** "Révision": the revision hub (mistakes, flashcards, saved, today). */
  Revision: { backLabel?: string } | undefined;
};

const Stack = createNativeStackNavigator<ExamsParamList>();

export default function ExamsNavigator() {
  return (
    <Stack.Navigator initialRouteName="ExamLanding" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ExamLanding" component={ExamLandingScreen} />
      <Stack.Screen name="OtherExams" component={OtherExamsScreen} />
      <Stack.Screen name="ExamBrowser" component={ExamBrowserScreen} />
      <Stack.Screen name="ExamOverview" component={ExamOverviewScreen} />
      <Stack.Screen name="ExamTake" component={ExamTakeScreen} />
      <Stack.Screen name="ExamResults" component={ExamResultsScreen} />
      <Stack.Screen name="ExamBuilder" component={ExamBuilderScreen} />
      <Stack.Screen name="ExamPreparation" component={ExamPreparationScreen} />
      <Stack.Screen name="SubjectReadiness" component={SubjectReadinessScreen} />
      <Stack.Screen name="Diagnostic" component={DiagnosticScreen} />
      <Stack.Screen name="ExamHistory" component={ExamHistoryScreen} />
      <Stack.Screen name="OfflinePacks" component={OfflinePacksScreen} />
      <Stack.Screen name="Quizzes" component={QuizzesScreen as any} />
      <Stack.Screen name="SavedQuestions" component={SavedQuestionsScreen} />
      <Stack.Screen name="BacBlanc" component={BacBlancScreen} />
      <Stack.Screen name="Revision" component={RevisionScreen} />
    </Stack.Navigator>
  );
}
