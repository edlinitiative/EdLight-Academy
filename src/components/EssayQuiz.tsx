import React, { useState, useMemo } from 'react';
import { useKatex, renderWithKatex } from '../utils/shared';
import useStore from '../contexts/store';
import '../styles/bd-practice.css';

interface EssayQuizProps {
  item: any;
  onScore?: (result: { correct: number; message: any; score: any }) => void;
}

export default function EssayQuiz({ item, onScore }: EssayQuizProps) {
  const katexReady = useKatex();
  const isCreole = useStore((st) => st.language) === 'ht';
  const tx = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [tooShort, setTooShort] = useState(false);
  const [textAns, setTextAns] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async () => {
    if (textAns.trim().length < 20) {
      setTooShort(true);
      return;
    }
    setTooShort(false);
    setIsLoading(true);
    setSubmitted(true);
    try {
      const response = await fetch('/api/grade-essay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: item.stem,
          context: item.context,
          answer: textAns,
          modelAnswer: item.correctText,
        }),
      });
      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }
      const result = await response.json();
      setFeedback(result);
      if (onScore) {
        onScore({
          correct: result.isCorrect ? 1 : 0,
          message: result.feedback,
          score: result.score,
        });
      }
    } catch (error) {
      console.error('Error grading essay:', error);
      setFeedback({
        feedback: tx('Cette réponse n’a pas pu être corrigée automatiquement. Compare-la avec la réponse modèle et ta leçon.', 'Repons sa a pa t ka korije otomatikman. Konpare l ak repons modèl la ak leson ou.'),
        score: '—',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const correctAnswerDisplay = useMemo(() => {
    return item.correctText || '';
  }, [item]);

  return (
    <div className="essay-quiz bd-q">
      <div className="quiz-card__question" dangerouslySetInnerHTML={renderWithKatex(item.stem, katexReady)} />

      {item.context && (
        <div className="hint-box">
          <div dangerouslySetInnerHTML={renderWithKatex(item.context, katexReady)} />
        </div>
      )}

      <div className="exam-take__short-answer-wrap">
        <textarea
          className="exam-take__short-answer-input"
          placeholder={tx('Rédige ta réponse ici (12 à 15 lignes).', 'Ekri repons ou isit la (12 a 15 liy).')}
          aria-label={tx('Ta réponse', 'Repons ou')}
          rows={10}
          value={textAns}
          onChange={(e) => setTextAns(e.target.value)}
          disabled={submitted || isLoading}
        />
        {tooShort && <p className="pq-correction__next" role="status">{tx('Développe un peu plus ta réponse avant de l’envoyer.', 'Devlope repons ou yon ti kras plis anvan ou voye l.')}</p>}
      </div>

      {!submitted && (
        <div className="quiz-card__controls">
          <button
            type="button"
            className="bd-btn bd-btn--primary bd-btn--lg"
            onClick={handleSubmit}
            disabled={isLoading || textAns.trim().length === 0}
            aria-busy={isLoading || undefined}
          >
            {tx('Envoyer pour correction', 'Voye pou koreksyon')}
          </button>
        </div>
      )}
      {isLoading && <p className="pq-correction__next" role="status">{tx('Correction en cours…', 'N ap korije…')}</p>}

      {submitted && feedback && (
        <div className="pq-live" aria-live="polite">
          <div className="pq-correction">
            <p className="pq-why__label">{tx('Correction', 'Koreksyon')}</p>
            <p className="pq-why">{feedback.feedback}</p>
            <dl className="pq-rows">
              <div className="pq-row">
                <dt>{tx('Note', 'Nòt')}</dt>
                <dd>{feedback.score}</dd>
              </div>
              {correctAnswerDisplay && (
                <div className="pq-row">
                  <dt>{tx('Réponse modèle', 'Repons modèl')}</dt>
                  <dd dangerouslySetInnerHTML={renderWithKatex(correctAnswerDisplay, katexReady)} />
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
