import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { debounce, form, FormField } from '@angular/forms/signals';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateDirective, TranslatePipe } from '@ngx-translate/core';
import { map, Observable } from 'rxjs';
import { Aggregation } from '../../models/page';
import {
  ONTOLOGY_LANGUAGES,
  OntologyLanguage,
  OntologyPayload,
  OntologyService,
  OntologyTreeOptions,
  TreeI18n
} from '../../ontology.service';
import { withPreviousValue } from '../../resource';
import { NodeDetailsComponent } from '../node-details/node-details.component';
import { OntologyNodeTypeComponent } from '../ontology-node-type/ontology-node-type.component';
import { TypedNodeDetails } from '../ontology.model';
import { TreeComponent } from '../tree/tree.component';
import { NodeInformation, TextAccessor, TreeNode } from '../tree/tree.service';

interface TreeViewModel {
  filter: string;
  tree: Array<TreeNode<OntologyPayload>>;
  textAccessor: TextAccessor<OntologyPayload>;
}

@Component({
  selector: 'dd-ontology-aggregation-modal',
  templateUrl: './ontology-aggregation-modal.component.html',
  styleUrl: './ontology-aggregation-modal.component.scss',
  imports: [
    DecimalPipe,
    FormField,
    TranslateDirective,
    TranslatePipe,
    OntologyNodeTypeComponent,
    TreeComponent,
    NodeDetailsComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OntologyAggregationModalComponent {
  /** Returns the selected IDs to the caller, or dismisses the modal without a result. */
  private readonly modal = inject(NgbActiveModal);
  /** Supplies ontology data and remembers the preferred language across modal openings. */
  private readonly ontologyService = inject(OntologyService);

  /** Holds the applied filter text and the current ontology language. */
  private readonly filterFormValue = signal({
    treeFilter: '',
    language: this.ontologyService.getPreferredLanguage()
  });
  /** Binds the search and language controls, debouncing only the search input. */
  readonly filterForm = form(this.filterFormValue, path => {
    debounce(path.treeFilter, 400);
  });
  /** Keeps filter edits from triggering language-dependent requests. */
  private readonly language = computed(() => this.filterFormValue().language);
  /** Languages offered in the modal's selector. */
  readonly languages = ONTOLOGY_LANGUAGES;

  /** Supplies selectable and initially selected IDs; loading starts once prepare() sets them. */
  private readonly treeOptions = signal<OntologyTreeOptions | undefined>(undefined);
  /** Loads the tree structure independently of filtering and language changes. */
  private readonly tree = rxResource({
    params: this.treeOptions,
    stream: ({ params }) => this.ontologyService.getTree(params)
  });
  /** Loads the node labels for the selected language. */
  private readonly treeI18n = rxResource({
    params: () => (this.treeOptions() ? this.language() : undefined),
    stream: ({ params: language }) => this.ontologyService.getTreeI18n(language)
  });
  /** Uses the last successful labels while replacements load or if they fail. */
  private readonly textAccessor = linkedSignal<
    TreeI18n | undefined,
    TextAccessor<OntologyPayload> | undefined
  >({
    source: () => (this.treeI18n.hasValue() ? this.treeI18n.value() : undefined),
    computation: (labels, previous) => {
      if (!labels) {
        return previous?.value;
      }
      return payload => labels.names[payload.type][payload.id];
    }
  });
  /** Supplies the tree inputs once the structure and labels are both available. */
  readonly treeView = computed<TreeViewModel | undefined>(() => {
    const textAccessor = this.textAccessor();
    if (!this.tree.hasValue() || !textAccessor) {
      return undefined;
    }
    return { tree: this.tree.value(), textAccessor, filter: this.filterFormValue().treeFilter };
  });

  /** Identifies the node shown in the details pane, independently of checkbox selection. */
  private readonly highlightedPayload = signal<OntologyPayload | undefined>(undefined);
  /** Loads localized details and keeps the previous result visible during loading. */
  private readonly details = withPreviousValue(
    rxResource({
      params: () => {
        const payload = this.highlightedPayload();
        return payload ? { payload, language: this.language() } : undefined;
      },
      stream: ({ params }) => this.getTypedNodeDetails(params.payload, params.language)
    })
  );
  /** Details to render, if any have loaded. */
  readonly highlightedNodeDetails = computed(() =>
    this.details.hasValue() ? this.details.value() : undefined
  );
  /** Checked nodes whose IDs are returned when the user confirms. */
  readonly selectedNodes = signal<Array<NodeInformation<OntologyPayload>>>([]);
  /** Maximum number of nodes the user may confirm; writable for tests. */
  maxSelectedNodes = 20;

  prepare(aggregation: Aggregation, selectedKeys: Array<string>) {
    this.treeOptions.set({
      selectableVariableIds: aggregation.buckets.map(bucket => bucket.key),
      selectedVariableIds: selectedKeys
    });
  }

  languageChanged() {
    this.ontologyService.setPreferredLanguage(this.filterFormValue().language);
  }

  private getTypedNodeDetails(
    payload: OntologyPayload,
    language: OntologyLanguage
  ): Observable<TypedNodeDetails> {
    switch (payload.type) {
      case 'ONTOLOGY':
        return this.ontologyService
          .getOntology(payload.id, language)
          .pipe(map(details => ({ type: 'ONTOLOGY', details })));
      case 'TRAIT_CLASS':
        return this.ontologyService
          .getTraitClass(payload.id, language)
          .pipe(map(details => ({ type: 'TRAIT_CLASS', details })));
      case 'TRAIT':
        return this.ontologyService
          .getTrait(payload.id, language)
          .pipe(map(details => ({ type: 'TRAIT', details })));
      case 'VARIABLE':
        return this.ontologyService
          .getVariable(payload.id, language)
          .pipe(map(details => ({ type: 'VARIABLE', details })));
    }
  }

  highlightNode(information: NodeInformation<OntologyPayload> | undefined) {
    if (information) {
      this.highlightedPayload.set(information.payload);
    }
  }

  ok() {
    this.modal.close(
      this.selectedNodes().map(nodeInformation => (nodeInformation.payload as OntologyPayload).id)
    );
  }

  cancel() {
    this.modal.dismiss();
  }
}
