import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import useStore from '../../contexts/store';
import {
  ArenaScreen,
  ArenaPanel,
  ArenaButton,
  ArenaHeader,
  ARENA_GUTTER,
} from '../../components/arena/ArenaKit';
import {
  TaskForm,
  WorkspacePanel,
} from '../../components/arena/WorkspaceKit';
import CompetitionsHome, { DoorCard } from '../../components/arena/CompetitionsHome';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { competitionRequest } from '../../services/competitionService';
import {
  workspaceError,
  WorkspaceError,
} from '../../../../shared/competition/client';
import {
  copyFor,
  taskPayload,
  workspacePage,
  type Task,
  type WorkspaceTarget,
} from '../../../../shared/competition/workspace';
import { resolveAppPath } from '../../navigation/arenaLinks';
import { CORNER } from '../../theme/theme';

export default function CompetitionWorkspaceScreen() {
  const navigation = useNavigation<any>(),
    route = useRoute<any>();
  const kind = (route.params?.kind || 'home') as WorkspaceTarget['kind'],
    id = route.params?.id || '';
  const uid = useStore((s) => s.user?.uid),
    ht = useStore((s) => s.language) === 'ht';
  const [data, setData] = useState<any>(null),
    [mine, setMine] = useState<any>(null),
    [error, setError] = useState(''),
    [mineError, setMineError] = useState(''),
    [notice, setNotice] = useState('');
  const [appliedDepartment, setAppliedDepartment] = useState('');
  const serial = useRef(0);
  const [dataUid, setDataUid] = useState<string | undefined>(uid);
  const visibleData = dataUid === uid ? data : null;
  const visibleMine = mine?.uid === uid ? mine : null;
  const refresh = useCallback(async () => {
    const n = ++serial.current;
    const [main, personal] = await Promise.allSettled([
      competitionRequest(
        kind === 'home' ? 'directory' : kind,
        kind === 'home'
          ? {
              department: appliedDepartment || undefined,
            }
          : { [`${kind}Id`]: id },
      ),
      uid ? competitionRequest('mine') : Promise.resolve(null),
    ]);
    if (n !== serial.current) return;
    if (main.status === 'fulfilled') {
      setDataUid(uid);
      setData(main.value);
      setError('');
    } else setError(workspaceError(main.reason?.code || 'network', ht));
    if (personal.status === 'fulfilled') {
      setMine(personal.value);
      setMineError('');
    } else setMineError(workspaceError(personal.reason?.code || 'network', ht));
  }, [kind, id, uid, ht, appliedDepartment]);
  useEffect(() => {
    setData(null);
    setMine(null);
    setError('');
    setMineError('');
    setNotice('');
    void refresh();
    return () => {
      serial.current++;
    };
  }, [refresh]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 15000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  const open = (path: string) => {
    if (/^https:\/\//.test(path)) {
      void Linking.openURL(path).catch(() =>
        setError(workspaceError('network', ht)),
      );
      return;
    }
    const target = resolveAppPath(path);
    if (target) navigation.push(target.screen, target.params);
  };
  const execute = async (
    task: Task,
    input: Record<string, string>,
    op: string,
  ) => {
    if (!uid || useStore.getState().user?.uid !== uid) {
      useStore.getState().toggleAuthModal();
      throw new WorkspaceError('unauthorized');
    }
    const out = await competitionRequest(task.action, {
      ...taskPayload(task, input, Date.now()),
      operationId: op,
    });
    if (useStore.getState().user?.uid !== uid)
      throw new WorkspaceError('unauthorized');
    setNotice(ht ? 'Aksyon an konfime.' : 'Action confirmée.');
    if (out.eventId && kind === 'home')
      open(`/arena/evenements/${out.eventId}`);
    else if (out.teamId && task.action === 'team-create')
      open(`/arena/equipes/${out.teamId}`);
    else if (out.leagueId && task.action === 'league-create')
      open(`/arena/ligues/${out.leagueId}`);
    else await refresh();
  };
  const renderTask = (task: Task) => (
    <TaskForm
      key={`${uid}:${task.id}`}
      task={task}
      ht={ht}
      uid={uid}
      execute={execute}
    />
  );
  const target: WorkspaceTarget = kind === 'home' ? { kind } : { kind, id };
  const page = visibleData
    ? workspacePage(target, visibleData, visibleMine, Date.now())
    : null;
  return (
    <ArenaScreen world={false}>
      <ArenaHeader
        onBack={() => navigation.goBack()}
        backLabel={ht ? 'Retounen' : 'Retour'}
        title={page ? copyFor(page.title, ht) : ht ? 'Konpetisyon' : 'Compétitions'}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: ARENA_GUTTER, paddingTop: 8, gap: 16, paddingBottom: 64 }}
      >
        {kind === 'home' ? (
          <View style={{ gap: 10 }}>
            <DoorCard
              art="arena-room"
              title={ht ? 'Tounwa ant zanmi' : 'Tournois entre amis'}
              onPress={() => navigation.push('Tournois', {})}
            />
            <DoorCard
              art="arena-live"
              title={ht ? 'Jwe yon pati' : 'Jouer une partie'}
              onPress={() => navigation.navigate('Main', { screen: 'Trivia' })}
            />
          </View>
        ) : null}
        {!uid ? (
          <ArenaButton
            label={ht ? 'Konekte pou patisipe' : 'Se connecter pour participer'}
            onPress={() => useStore.getState().toggleAuthModal()}
          />
        ) : null}
        {error || mineError || (kind !== 'home' && data?.errors?.length) ? (
          <ArenaPanel tone="warn">
            <Text
              accessibilityRole="alert"
              style={[arenaType.status, { color: C.ink }]}
            >
              {error ||
                mineError ||
                (ht
                  ? 'Gen yon seksyon ki pa disponib.'
                  : 'Une section est indisponible.')}
            </Text>
            <ArenaButton
              variant="secondary"
              label={ht ? 'Eseye ankò' : 'Réessayer'}
              onPress={() => {
                void refresh();
              }}
            />
          </ArenaPanel>
        ) : null}
        {!visibleData && !error ? (
          <View
            accessibilityLiveRegion="polite"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <ActivityIndicator color={C.coral} />
            <Text style={[arenaType.status, { color: C.muted }]}>
              {ht ? 'Ap chaje…' : 'Chargement…'}
            </Text>
          </View>
        ) : null}
        {notice ? (
          <View
            style={{
              backgroundColor: C.successSoft,
              borderRadius: CORNER,
              padding: 12,
            }}
          >
            <Text
              accessibilityLiveRegion="polite"
              style={[arenaType.status, { color: C.ink }]}
            >
              {notice}
            </Text>
          </View>
        ) : null}
        {page && kind === 'home' ? (
          <CompetitionsHome
            key={`${uid}`}
            panels={page.panels}
            ht={ht}
            inviteCode={visibleMine?.inviteCode}
            schools={visibleData?.schools || []}
            failed={!!visibleData?.errors?.length}
            onRetry={() => { void refresh(); }}
            onOpen={open}
            renderTask={renderTask}
            department={appliedDepartment}
            onDepartment={setAppliedDepartment}
          />
        ) : (
          page?.panels.map((panel, index) => (
            <WorkspacePanel
              key={`${uid}:${kind}:${id}:${index}`}
              panel={panel}
              ht={ht}
              onOpen={open}
              renderTask={renderTask}
            />
          ))
        )}
        {data?.cursor ? (
          <ArenaButton
            variant="secondary"
            label={ht ? 'Plis evènman' : 'Plus d’événements'}
            onPress={() => {
              // Same filters as the list on screen (the applied ones, not
              // whatever is half-typed in the browse fields).
              void competitionRequest('directory', {
                cursor: data.cursor,
                department: appliedDepartment || undefined,
              })
                .then((next) =>
                  setData({
                    ...next,
                    events: [...(data.events || []), ...(next.events || [])],
                  }),
                )
                .catch(() => setError(workspaceError('network', ht)));
            }}
          />
        ) : null}
      </ScrollView>
    </ArenaScreen>
  );
}
