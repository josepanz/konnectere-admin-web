import { zodResolver } from '@hookform/resolvers/zod';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { getAdminClient } from '../api/default-client';
import { keys } from '../api/keys';
import { useAction } from '../hooks/use-action';
import { useMessages } from '../i18n/i18n';
import type { Messages } from '../i18n/messages';

function buildSchema(t: Messages) {
  return z
    .object({
      mode: z.enum(['password', 'invite']),
      email: z.union([z.literal(''), z.email(t.common.invalidEmail)]),
      username: z.string().trim(),
      displayName: z.string().trim(),
      password: z.string(),
    })
    .superRefine((v, ctx) => {
      if (!v.email && !v.username) {
        ctx.addIssue({ code: 'custom', path: ['email'], message: t.users.identifierRequired });
      }
      if (v.mode === 'invite' && !v.email) {
        ctx.addIssue({ code: 'custom', path: ['email'], message: t.users.inviteNeedsEmail });
      }
      if (v.mode === 'password' && !v.password) {
        ctx.addIssue({ code: 'custom', path: ['password'], message: t.common.required });
      }
    });
}

export function UserCreateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useMessages();
  const schema = useMemo(() => buildSchema(t), [t]);
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { mode: 'password', email: '', username: '', displayName: '', password: '' },
  });
  const mode = useWatch({ control: form.control, name: 'mode' });
  const create = useAction(
    (v: Values) =>
      getAdminClient().createUser({
        invite: v.mode === 'invite',
        ...(v.email ? { email: v.email } : {}),
        ...(v.username ? { username: v.username } : {}),
        ...(v.displayName ? { displayName: v.displayName } : {}),
        ...(v.mode === 'password' ? { password: v.password } : {}),
      }),
    {
      success: (data) => (data.invitation?.sent ? t.users.invited : t.users.created),
      invalidate: [keys.users],
      onSuccess: () => {
        form.reset();
        onOpenChange(false);
      },
    },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.users.new}</DialogTitle>
          <DialogDescription>{t.users.newDescription}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="flex flex-col gap-3"
            onSubmit={form.handleSubmit((v) => create.mutate(v))}
            noValidate
          >
            <FormField
              control={form.control}
              name="mode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.users.mode}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="password">{t.users.modePassword}</SelectItem>
                      <SelectItem value="invite">{t.users.modeInvite}</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.users.email}</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.users.username}</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.users.displayName}</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
            {mode === 'password' ? (
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.users.password}</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" {...field} />
                    </FormControl>
                    <FormDescription>{t.users.passwordHelp}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t.users.inviteHelp}</p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" loading={create.isPending}>
                {t.common.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
