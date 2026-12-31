'use client';

import { useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { NewTournamentFrame } from '@/components/shell/Frames';
import { FinishOneFirst } from '@/components/tournaments/FinishOneFirst';
import { Questions } from './Questions';

/** The questions, or a way to make room first when every place on air is taken. */
export function NewTournament() {
  const me = useQuery(api.users.currentUser);
  const places = useQuery(api.tournaments.onAir);
  // Once the questions are up they stay, so nobody loses their answers if the last
  // place goes meanwhile. The server checks again when they create it.
  const [hasRoom, setHasRoom] = useState(false);
  if (places && !places.full && !hasRoom) setHasRoom(true);

  if (hasRoom && me) return <Questions key={me._id} userId={me._id} />;
  if (!places || !me) return <NewTournamentFrame />;
  return (
    <NewTournamentFrame>
      <FinishOneFirst places={places} />
    </NewTournamentFrame>
  );
}
