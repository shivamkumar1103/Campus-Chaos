import { useState, useEffect } from "react";
import { Loader2, Lock, ShieldAlert } from "lucide-react";
import { Button, Input, Label } from "@/components/ui";
import { Modal } from "@/features/lost-found/components/Modal";
import { cn } from "@/lib/utils";

export function ConnectContineoModal({
  open,
  onClose,
  defaultUsn = "",
  defaultVerificationType = "father",
  challenge = null,
  isSyncing = false,
  error = "",
  onSubmitSync,
  onSubmitVerify,
}) {
  const isUsnLocked = Boolean(defaultUsn && defaultUsn.trim());
  const [usn, setUsn] = useState(defaultUsn);
  const [dob, setDob] = useState("");
  const [verificationType, setVerificationType] = useState(
    defaultVerificationType,
  );
  const [phoneLast4, setPhoneLast4] = useState("");

  useEffect(() => {
    if (open) {
      setUsn((defaultUsn || "").trim().toUpperCase());
      setVerificationType(defaultVerificationType || "father");
      setPhoneLast4("");
    }
  }, [open, defaultUsn, defaultVerificationType]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (challenge) {
      onSubmitVerify({
        challengeToken: challenge.challengeToken,
        verificationType,
        phoneLast4: phoneLast4.trim(),
      });
      return;
    }

    onSubmitSync({
      usn: (isUsnLocked ? defaultUsn : usn).trim().toUpperCase(),
      dob,
      verificationType,
      phoneLast4: phoneLast4.trim(),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      label={
        challenge ? "Contineo Step 2 Verification" : "Link Contineo Portal"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {challenge ? (
          <div className="brutal-sm bg-sun p-3 text-ink">
            <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider uppercase">
              <ShieldAlert className="size-4 shrink-0" /> Confirmation Required
            </p>
            <p className="mt-1 text-xs font-semibold">{challenge.prompt}</p>
          </div>
        ) : (
          <div className="brutal-sm bg-cobalt/10 p-3 text-xs leading-relaxed font-medium dark:bg-void">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-widest uppercase">
              <Lock className="size-3.5" /> Encrypted 1-Click Sync
            </p>
            <p className="mt-1 opacity-85">
              Your Date of Birth and parent phone suffix are encrypted on the
              server so you can refresh attendance from{" "}
              <span className="font-mono font-bold">parents.nie.ac.in</span> in
              one click.
            </p>
          </div>
        )}

        {error && (
          <div className="brutal-sm bg-hyper p-3 text-xs font-bold text-white">
            {error}
          </div>
        )}

        {!challenge && (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="contineo-usn">University Seat Number (USN)</Label>
                {isUsnLocked && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider uppercase opacity-70">
                    <Lock className="size-3" /> Permanent
                  </span>
                )}
              </div>
              <Input
                id="contineo-usn"
                value={usn}
                onChange={(e) => {
                  if (!isUsnLocked) {
                    setUsn(e.target.value.toUpperCase());
                  }
                }}
                readOnly={isUsnLocked}
                aria-readonly={isUsnLocked}
                className={
                  isUsnLocked
                    ? "cursor-not-allowed bg-ink/5 font-mono font-bold opacity-80 dark:bg-white/5"
                    : undefined
                }
                placeholder="e.g. 4NI23CS001"
                required
                autoComplete="off"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contineo-dob">
                Date of Birth (Contineo Password)
              </Label>
              <Input
                id="contineo-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                required
              />
            </div>
          </>
        )}

        <div className="space-y-2">
          <Label>Parent Mobile Confirmation (Last 4 Digits)</Label>
          <div className="grid grid-cols-2 gap-2">
            {["father", "mother"].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setVerificationType(type)}
                className={cn(
                  "brutal-sm cursor-pointer px-3 py-2 font-mono text-xs font-bold tracking-wider uppercase transition-colors",
                  verificationType === type
                    ? "bg-ink text-cream dark:bg-acid dark:text-obsidian"
                    : "bg-paper text-ink hover:bg-sun dark:bg-void dark:text-cream",
                )}
              >
                {type === "father" ? "Father's Phone" : "Mother's Phone"}
              </button>
            ))}
          </div>
          <Input
            id="contineo-phone-last4"
            type="text"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            value={phoneLast4}
            onChange={(e) =>
              setPhoneLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
            }
            placeholder="Last 4 digits (e.g. 4821)"
            required
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Button type="submit" disabled={isSyncing} className="flex-1">
            {isSyncing ? (
              <>
                <Loader2 className="animate-spin" /> Syncing...
              </>
            ) : challenge ? (
              "Verify & Fetch"
            ) : (
              "Save & Sync Attendance"
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
