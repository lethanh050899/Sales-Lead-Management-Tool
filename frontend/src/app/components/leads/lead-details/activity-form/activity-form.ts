import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  Injector,
  OnInit,
  ElementRef,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import type { ActivityType } from '../../../../../+core/model/activity';
import { LeadsFacade } from '../../../../../+state/leads/leads.facade';

@Component({
  selector: 'app-activity-form',
  imports: [ReactiveFormsModule],
  templateUrl: './activity-form.html',
  styleUrl: './activity-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityForm implements OnInit {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly facade = inject(LeadsFacade);
  readonly saveState = this.facade.saveState;
  readonly types: ActivityType[] = ['call', 'email', 'sms', 'visit', 'note'];
  readonly form = new FormGroup({
    type: new FormControl<ActivityType | ''>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    notes: new FormControl('', {
      nonNullable: true,
      validators: [
        (control) => {
          const notes = String(control.value).trim();
          return !notes ? { required: true } : notes.length > 2000 ? { maxlength: true } : null;
        },
      ],
    }),
  });

  ngOnInit(): void {
    effect(
      () => {
        const state = this.saveState();
        if (state.status === 'loading') this.form.disable({ emitEvent: false });
        else this.form.enable({ emitEvent: false });
        if (state.status === 'success') this.form.reset();
      },
      { injector: this.injector },
    );
  }

  submit() {
    if (this.saveState().status === 'loading') return;
    this.form.markAllAsTouched();
    const { type, notes } = this.form.getRawValue();
    if (this.form.invalid || !type) {
      this.host.nativeElement
        .querySelector<HTMLElement>(this.form.controls.type.invalid ? 'select' : 'textarea')
        ?.focus();
      return;
    }
    this.facade.saveActivity({ type, notes });
  }
}
