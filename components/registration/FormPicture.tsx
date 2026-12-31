import type { ReactNode } from 'react';
import { Calendar, Camera, ChevronDown, IndianRupee, Smartphone } from 'lucide-react';
import {
  CHOICES,
  feeProblem,
  rolesOf,
  SHIRT,
  type ChoiceKey,
  type SignupChoices,
} from '@/components/registration/signupChoices';
import { QrCode } from '@/components/share/QrCode';
import { normalizePhone, type CustomField } from '@/convex/lib/registration';
import type { Sport } from '@/convex/lib/sports';
import { formatPhone, formatRupees } from '@/helpers/format';
import { buildUpiUri } from '@/helpers/upi';
import { cn } from '@/lib/utils';

type PictureField = { key: string; label: string; icon?: ReactNode; options?: string[]; isAsked: boolean };

const TYPE_ICON: Partial<Record<CustomField['type'], ReactNode>> = {
  select: <ChevronDown />,
  multiselect: <ChevronDown />,
  date: <Calendar />,
};

/** Everything the form can ask, in the order players see it. */
function fieldsOf(choices: SignupChoices, sport: Sport): PictureField[] {
  const { asks, questions } = choices;
  const roles = rolesOf(choices, sport);
  const picture: Record<ChoiceKey, { icon?: ReactNode; options?: string[] }> = {
    role: { icon: roles.length > 0 && <ChevronDown />, options: roles },
    photo: { icon: <Camera /> },
    age: {},
    shirt: { icon: <ChevronDown />, options: SHIRT.options },
    fee: { icon: <IndianRupee /> },
  };
  const fields = CHOICES.map(({ key, label }) => ({ key, label, ...picture[key], isAsked: asks.includes(key) }));
  const own = questions.map(({ id, label, type, options }) => ({
    key: id,
    label,
    icon: TYPE_ICON[type],
    options,
    isAsked: true,
  }));
  return [...fields.filter(({ key }) => key !== 'fee'), ...own, ...fields.filter(({ key }) => key === 'fee')];
}

/** The form as players will see it, with each question landing on it as it is picked. */
export function FormPicture({ name, choices, sport }: { name: string; choices: SignupChoices; sport: Sport }) {
  const fields = fieldsOf(choices, sport);
  const asked = fields.filter(({ isAsked }) => isAsked);
  // They keep their room, so the choices below the picture never move away from the finger.
  const free = fields.filter(({ isAsked }) => !isAsked);
  const labels = ['Name', 'Mobile number', ...asked.map(({ label }) => label)];
  return (
    <PlayersPhone name={name} label={`The form players see. It asks for: ${labels.join(', ')}.`}>
      <div className="grid grid-cols-2 gap-1.5 short:grid-cols-3 short:gap-1 lg:gap-x-4 lg:gap-y-5">
        <Row label="Full name" />
        <Row label="Mobile number" />
        {[...asked, ...free].map(({ key, label, icon, options, isAsked }) => (
          <Row key={key} label={label} icon={icon} options={options} isOff={!isAsked} />
        ))}
      </div>
    </PlayersPhone>
  );
}

function Row({
  label,
  icon,
  options = [],
  isOff,
}: {
  label: string;
  icon?: ReactNode;
  options?: string[];
  isOff?: boolean;
}) {
  return (
    <div key={String(isOff)} className={cn('min-w-0', isOff ? 'invisible' : 'animate-rise')}>
      <p className="mb-1.5 hidden truncate font-semibold lg:block">{label}</p>
      <p className="flex h-8 items-center gap-1.5 rounded-md border border-input px-2 short:px-1.5 text-[0.8125rem] font-semibold short:h-6 lg:h-11 lg:rounded-lg lg:px-3 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground short:[&>svg]:hidden lg:[&>svg]:size-5">
        <span className="flex-1 truncate lg:hidden">{label}</span>
        {options.length > 0 && (
          <span className="hidden flex-1 truncate text-base font-normal text-muted-foreground lg:block">
            {options.join(', ')}
          </span>
        )}
        {icon}
      </p>
    </div>
  );
}

/** What players see before they pay, to check it against the organizer's own UPI app. */
export function FeePicture({
  name,
  choices,
  hasTitle = true,
}: {
  name: string;
  choices: SignupChoices;
  /** Off right under a picture that has the name already. */
  hasTitle?: boolean;
}) {
  const { upiId, upiPhone, payeeName } = choices;
  const phone = normalizePhone(upiPhone);
  const amount = Number(choices.feeAmount);
  const isReady = feeProblem(choices) === null;
  return (
    <PlayersPhone name={hasTitle ? name : undefined}>
      <div className="flex items-center gap-4 lg:gap-6">
        {isReady && upiId.trim() ? (
          <QrCode
            url={buildUpiUri({
              upiId: upiId.trim(),
              payeeName: payeeName.trim() || name,
              amount,
              note: `${name} entry`,
            })}
            label="The UPI QR code players scan to pay"
            className="size-24 short:size-16 lg:size-44"
          />
        ) : (
          <div className="flex size-24 short:size-16 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-input text-muted-foreground lg:size-44">
            {phone ? (
              <Smartphone className="size-8 lg:size-12" aria-hidden />
            ) : (
              <IndianRupee className="size-8 lg:size-12" aria-hidden />
            )}
          </div>
        )}
        <div className="min-w-0">
          <p className="figure text-3xl lg:text-5xl">
            {amount > 0 ? formatRupees(amount) : <span className="text-muted-foreground">₹</span>}
          </p>
          <p className="truncate text-[0.9375rem] text-muted-foreground lg:text-lg">
            to {payeeName.trim() || 'your name'}
          </p>
          {(upiId || !phone) && (
            <p className={cn('font-semibold break-all lg:text-lg', !upiId && 'text-muted-foreground')}>
              {upiId || 'name@bank'}
            </p>
          )}
          {phone && <p className="font-semibold tabular-nums lg:text-lg">{formatPhone(phone)}</p>}
        </div>
      </div>
      {/* Keeps its room, so the fields below the picture don't move once there is something to check. */}
      <p
        className={cn(
          'mt-3 border-t border-border pt-2.5 text-[0.9375rem] short:mt-2 short:pt-2 lg:mt-6 lg:pt-5 lg:text-lg',
          !upiId && !phone && 'invisible',
        )}
      >
        {phone && !upiId ? 'Check every digit.' : 'Check the UPI ID letter by letter.'}
      </p>
    </PlayersPhone>
  );
}

/** The player's side: the tournament's name on blue, and what they fill in under it. */
function PlayersPhone({ name, label, children }: { name?: string; label?: string; children: ReactNode }) {
  return (
    // The page pads whatever is in the picture area, so the card sits inside this.
    <div className="w-full self-center">
      <div
        role={label && 'img'}
        aria-label={label}
        className="mx-auto w-full max-w-md overflow-hidden rounded-xl bg-surface text-foreground lg:rounded-3xl"
      >
        {name && (
          <p className="heading truncate bg-ink px-3 py-2 text-[0.9375rem] text-white short:hidden lg:px-6 lg:py-4 lg:text-xl">
            {name}
          </p>
        )}
        <div className="p-3 short:p-2 lg:p-6">{children}</div>
      </div>
    </div>
  );
}
