import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { ChevronDown, ChevronUp, ChevronRight, Send, Flag, Ban, Trash2, MessageCircle } from 'lucide-react-native';
import { addComment, subscribeToComments, reportComment, blockUser, deleteComment, getUserProfile } from '../services/firebase';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import { CORNER } from '../theme/theme';
import Icon from './ui/Icon';

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  if (ts.seconds) return ts.seconds * 1000;
  return 0;
}

function timeAgo(ts: any, isCreole: boolean): string {
  const ms = toMillis(ts);
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return isCreole ? 'kounye a' : "à l'instant";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  return `${Math.floor(h / 24)} j`;
}

/**
 * Per-lesson discussion. Uses the SAME `comments` Firestore collection and
 * threadKey (`comments: {courseId}:{lessonId}`) as the web, so threads stay in
 * sync across web + mobile. Real-time via subscribeToComments; posting requires
 * sign-in (otherwise prompts the auth modal).
 */
export default function LessonComments({ threadKey, isCreole }: { threadKey: string; isCreole: boolean }) {
  const { colors, fonts, isDark } = useTheme();
  const user = useStore((s) => s.user);
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const setShowAuthModal = useStore((s) => s.setShowAuthModal);

  const [comments, setComments] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [posting, setPosting] = useState(false);
  // Moderation (UGC): blocked author ids + locally-reported comment ids
  const [blockedUsers, setBlockedUsers] = useState<string[]>([]);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!threadKey) return;
    const unsub = subscribeToComments(threadKey, setComments);
    return () => { try { unsub && unsub(); } catch { /* ignore */ } };
  }, [threadKey]);

  // Load the current user's blocked authors so their comments stay hidden
  useEffect(() => {
    if (!user?.uid) { setBlockedUsers([]); return; }
    let active = true;
    getUserProfile(user.uid).then((p: any) => {
      if (active && Array.isArray(p?.blockedUsers)) setBlockedUsers(p.blockedUsers);
    }).catch(() => { /* ignore */ });
    return () => { active = false; };
  }, [user?.uid]);

  const post = async () => {
    const t = text.trim();
    if (!t || !user) return;
    setPosting(true);
    try { await addComment(threadKey, t, user); setText(''); } catch { /* ignore */ } finally { setPosting(false); }
  };

  const handleReport = (c: any) => {
    if (!user) return setShowAuthModal(true);
    reportComment(c.id, threadKey, 'inappropriate', user)
      .then(() => {
        setReportedIds((ids) => (ids.includes(c.id) ? ids : [...ids, c.id]));
        Alert.alert('', isCreole ? 'Mèsi, ou siyale kòmantè sa a' : 'Merci, ce commentaire a été signalé');
      })
      .catch(() => { /* ignore */ });
  };

  const handleBlock = (c: any) => {
    if (!user) return setShowAuthModal(true);
    blockUser(user.uid, c.authorId)
      .then(() => setBlockedUsers((ids) => (ids.includes(c.authorId) ? ids : [...ids, c.authorId])))
      .catch(() => { /* ignore */ });
  };

  const handleDelete = (c: any) => {
    Alert.alert(
      isCreole ? 'Efase kòmantè sa a ?' : 'Supprimer ce commentaire ?',
      undefined,
      [
        { text: isCreole ? 'Anile' : 'Annuler', style: 'cancel' },
        { text: isCreole ? 'Efase' : 'Supprimer', style: 'destructive', onPress: () => { deleteComment(c.id).catch(() => { /* ignore */ }); } },
      ],
    );
  };

  // Hide comments the user blocked or already reported this session
  const visibleComments = comments.filter(
    (c) => !reportedIds.includes(c.id) && !blockedUsers.includes(c.authorId),
  );

  // r8: an empty thread is a plain "›" row that opens the composer directly
  // (guests go to sign-in, the composer needs an account) — no "0" value.
  const empty = visibleComments.length === 0;
  const onRowPress = () => {
    if (empty && !expanded && !isAuthenticated) { setShowAuthModal(true); return; }
    setExpanded((e) => !e);
  };
  const sendDisabled = !text.trim() || posting;

  const small = { fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: colors.muted };
  return (
    // Boards: one hairline row (web "Questions et discussion"), opening in place.
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginBottom: 16 }}>
      <TouchableOpacity
        onPress={onRowPress}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={empty
          ? (isCreole ? 'Kesyon ak diskisyon, ekri yon kòmantè' : 'Questions et discussion, écrire un commentaire')
          : `${isCreole ? 'Kesyon ak diskisyon' : 'Questions et discussion'}, ${visibleComments.length} ${isCreole ? 'mesaj' : visibleComments.length > 1 ? 'messages' : 'message'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 }}
      >
        {/* A regular row (same face as Flashcards) with the count as its value. */}
        {/* r12: the small leading line icon; 10 + 4 = the bd Row's 14pt gap, aligned with Flashcards. */}
        <Icon as={MessageCircle} size="md" color={colors.azure} style={{ marginRight: 4 }} />
        <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>
          {isCreole ? 'Kesyon ak diskisyon' : 'Questions et discussion'}
        </Text>
        {!empty ? (
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink, fontVariant: ['tabular-nums'] }}>
            {visibleComments.length}
          </Text>
        ) : null}
        {expanded
          ? <Icon as={ChevronUp} color={colors.faint} size="md" />
          : empty ? <Icon as={ChevronRight} color={colors.faint} size="md" /> : <Icon as={ChevronDown} color={colors.faint} size="md" />}
      </TouchableOpacity>

      {expanded ? (
        <View style={{ paddingBottom: 16, gap: 16 }}>
          {/* Composer / sign-in */}
          {isAuthenticated ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={isCreole ? 'Ekri yon kòmantè…' : 'Écris un commentaire…'}
                placeholderTextColor={colors.faint}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                multiline
                autoFocus={empty}
                style={{ flex: 1, minHeight: 48, maxHeight: 120, borderRadius: CORNER, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 15, color: colors.ink, backgroundColor: colors.surface }}
              />
              <TouchableOpacity
                onPress={post}
                disabled={sendDisabled}
                accessibilityRole="button"
                accessibilityLabel={isCreole ? 'Voye' : 'Envoyer'}
                style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: sendDisabled && !posting ? colors.surface : colors.azureFill, alignItems: 'center', justifyContent: 'center' }}
              >
                {posting ? <ActivityIndicator color="#fff" size="small" /> : <Icon as={Send} color={sendDisabled ? colors.faint : '#fff'} size="md" />}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => setShowAuthModal(true)}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.azure }}>
                {/* r8: no inline "Se connecter" — the action is the comment itself (sign-in follows). */}
                {isCreole ? 'Ekri yon kòmantè' : 'Écrire un commentaire'}
              </Text>
            </TouchableOpacity>
          )}

          {/* Thread — rows separated by space, never a line. */}
          {empty ? null : (
            visibleComments.map((c) => {
              const isOwn = !!user?.uid && c.authorId === user.uid;
              return (
                <View key={c.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                    <View style={{ width: 30, height: 30, borderRadius: 999, backgroundColor: colors.azureSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: colors.azureInk }}>
                        {String(c.authorName || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 18, color: colors.ink }}>{c.authorName || (isCreole ? 'Elèv' : 'Élève')}</Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint }}>{timeAgo(c.created_at, isCreole)}</Text>
                  </View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink, marginLeft: 40 }}>{c.text}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, marginLeft: 40, marginTop: 4 }}>
                    {isOwn ? (
                      <TouchableOpacity accessibilityRole="button" onPress={() => handleDelete(c)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 }}>
                        <Icon as={Trash2} color={colors.muted} size="xs" />
                        <Text style={small}>{isCreole ? 'Efase' : 'Supprimer'}</Text>
                      </TouchableOpacity>
                    ) : (
                      <>
                        <TouchableOpacity accessibilityRole="button" onPress={() => handleReport(c)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 }}>
                          <Icon as={Flag} color={colors.muted} size="xs" />
                          <Text style={small}>{isCreole ? 'Sinyale' : 'Signaler'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity accessibilityRole="button" onPress={() => handleBlock(c)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 }}>
                          <Icon as={Ban} color={colors.muted} size="xs" />
                          <Text style={small}>{isCreole ? 'Bloke' : 'Bloquer'}</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}
