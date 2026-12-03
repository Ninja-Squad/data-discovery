import { TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { of, ReplaySubject, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { createMock, MockObject } from '../../../test/mock';
import { provideI18nTesting } from '../../i18n/mock-18n';
import { toAggregation } from '../../models/test-model-generators';
import {
  OntologyDetails,
  OntologyPayload,
  OntologyService,
  TraitClassDetails,
  TraitDetails,
  TreeI18n,
  VariableDetails
} from '../../ontology.service';
import { TreeNode } from '../tree/tree.service';
import { OntologyAggregationModalComponent } from './ontology-aggregation-modal.component';

class OntologyAggregationModalComponentTester {
  readonly fixture = TestBed.createComponent(OntologyAggregationModalComponent);
  readonly componentInstance = this.fixture.componentInstance;

  readonly treeFilter = page.getByCss('#tree-filter');
  readonly language = page.getByCss('#language');
  readonly tree = page.getByCss('dd-tree');
  readonly nodeDetails = page.getByCss('dd-node-details');
  readonly limitSelection = page.getByCss('#limit-selection');
  readonly ok = page.getByCss('#ok-button');
  readonly cancel = page.getByCss('#cancel-button');

  nodeContaining(text: string): HTMLElement | null {
    return (
      Array.from(
        this.fixture.nativeElement.querySelectorAll('.node-payload') as NodeListOf<HTMLElement>
      ).find(element => element.textContent?.includes(text)) ?? null
    );
  }

  nodeCheckboxContaining(text: string): HTMLInputElement | null {
    const nodeElements = Array.from(
      this.fixture.nativeElement.querySelectorAll('dd-node') as NodeListOf<HTMLElement>
    );
    for (const nodeElement of nodeElements) {
      const payloadElement = nodeElement.querySelector('.node-payload');
      if (payloadElement?.textContent?.includes(text)) {
        return nodeElement.querySelector('input');
      }
    }
    return null;
  }
}

describe('OntologyAggregationModalComponent', () => {
  let activeModal: MockObject<NgbActiveModal>;
  let ontologyService: MockObject<OntologyService>;
  let tester: OntologyAggregationModalComponentTester;
  let treeSubject: Subject<Array<TreeNode<OntologyPayload>>>;
  let treeI18nSubject: Subject<TreeI18n>;
  let tree: Array<TreeNode<OntologyPayload>>;
  let treeI18n: TreeI18n;

  beforeEach(async () => {
    activeModal = createMock(NgbActiveModal);
    ontologyService = createMock(OntologyService);

    TestBed.configureTestingModule({
      providers: [
        provideI18nTesting(),
        { provide: NgbActiveModal, useValue: activeModal },
        { provide: OntologyService, useValue: ontologyService }
      ]
    });

    ontologyService.getPreferredLanguage.mockReturnValue('FR');

    // Start without a response, but replay it if the resource subscribes after it arrives.
    treeSubject = new ReplaySubject<Array<TreeNode<OntologyPayload>>>(1);
    treeI18nSubject = new ReplaySubject<TreeI18n>(1);

    ontologyService.getTree.mockReturnValue(treeSubject);
    ontologyService.getTreeI18n.mockReturnValue(treeI18nSubject);

    tester = new OntologyAggregationModalComponentTester();
    tester.componentInstance.prepare(toAggregation('o', ['v1', 'v2', 'v3']), ['v2']);

    tree = [
      {
        payload: {
          type: 'ONTOLOGY',
          id: 'o1'
        },
        children: [
          {
            payload: {
              type: 'TRAIT_CLASS',
              id: 'tc1'
            },
            children: [
              {
                payload: {
                  type: 'TRAIT',
                  id: 't1'
                },
                children: [
                  {
                    payload: {
                      type: 'VARIABLE',
                      id: 'v1'
                    },
                    children: []
                  },
                  {
                    payload: {
                      type: 'VARIABLE',
                      id: 'v2'
                    },
                    selected: true,
                    children: []
                  },
                  {
                    payload: {
                      type: 'VARIABLE',
                      id: 'v3'
                    },
                    children: []
                  }
                ]
              }
            ]
          }
        ]
      }
    ];

    treeI18n = {
      language: 'FR',
      names: {
        ONTOLOGY: {
          o1: 'O1'
        },
        TRAIT_CLASS: {
          tc1: 'TC1'
        },
        TRAIT: {
          t1: 'T1'
        },
        VARIABLE: {
          v1: 'V1',
          v2: 'V2',
          v3: 'V3'
        }
      }
    };
  });

  afterEach(() => vi.useRealTimers());

  test('should display a tree with the default language selected', async () => {
    await expect.element(tester.tree).not.toBeInTheDocument();
    await expect.element(tester.nodeDetails).not.toBeInTheDocument();

    treeSubject.next(tree);
    treeI18nSubject.next(treeI18n);
    await tester.fixture.whenStable();

    await expect.element(tester.tree).toBeInTheDocument();
    await expect.element(tester.treeFilter).toHaveValue('');
    await expect.element(tester.language).toHaveDisplayValue('Français');
    await expect.element(tester.nodeDetails).not.toBeInTheDocument();

    await expect.element(tester.tree).toMatchTextContent('O1');
    await expect.element(tester.tree).toMatchTextContent('Ontology');

    await expect.element(tester.tree).toMatchTextContent('TC1');
    await expect.element(tester.tree).toMatchTextContent('Trait class');

    await expect.element(tester.tree).toMatchTextContent('T1');
    await expect.element(tester.tree).toMatchTextContent('Trait');

    await expect.element(tester.tree).toMatchTextContent('V1');
    await expect.element(tester.tree).toMatchTextContent('Variable');

    expect(ontologyService.getTree).toHaveBeenCalledWith({
      selectableVariableIds: ['v1', 'v2', 'v3'],
      selectedVariableIds: ['v2']
    });
    expect(ontologyService.getTreeI18n).toHaveBeenCalledWith('FR');
    expect(ontologyService.setPreferredLanguage).not.toHaveBeenCalled();
  });

  describe('once initialized', () => {
    beforeEach(async () => {
      treeSubject.next(tree);
      treeI18nSubject.next(treeI18n);
      await tester.fixture.whenStable();
    });

    test('should filter', async () => {
      await expect.element(tester.tree).toMatchTextContent('TC1');

      await tester.treeFilter.fill('TC45');

      await expect.element(tester.tree).not.toMatchTextContent('TC1');

      await tester.treeFilter.fill('');

      await expect.element(tester.tree).toMatchTextContent('TC1');
    });

    test('should debounce typing but apply the filter immediately on blur', async () => {
      const input = tester.treeFilter.element() as HTMLInputElement;
      input.focus();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      input.value = 'TC45';
      input.dispatchEvent(new Event('input'));
      tester.fixture.detectChanges();

      await vi.advanceTimersByTimeAsync(399);
      tester.fixture.detectChanges();
      expect(tester.nodeContaining('TC1')).not.toBeNull();

      input.blur();
      tester.fixture.detectChanges();
      expect(tester.nodeContaining('TC1')).toBeNull();
    });

    test('should highlight ontology node', async () => {
      ontologyService.getOntology.mockReturnValue(
        of({ ontologyName: 'O1', links: [] } as OntologyDetails)
      );
      tester.nodeContaining('O1')!.click();

      await expect.element(tester.nodeDetails).toMatchTextContent('O1');
    });

    test('should highlight trait class node', async () => {
      ontologyService.getTraitClass.mockReturnValue(of({ name: 'TC1' } as TraitClassDetails));
      tester.nodeContaining('TC1')!.click();

      await expect.element(tester.nodeDetails).toMatchTextContent('TC1');
    });

    test('should highlight trait node', async () => {
      ontologyService.getTrait.mockReturnValue(
        of({ name: 'T1', synonyms: [], alternativeAbbreviations: [] } as TraitDetails)
      );
      tester.nodeContaining('T1')!.click();

      await expect.element(tester.nodeDetails).toMatchTextContent('T1');
    });

    test('should highlight variable node', async () => {
      ontologyService.getVariable.mockReturnValue(
        of({
          name: 'V2',
          synonyms: [],
          contextOfUse: [],
          trait: { name: 'T1', synonyms: [], alternativeAbbreviations: [] }
        } as VariableDetails)
      );
      tester.nodeContaining('V2')!.click();

      await expect.element(tester.nodeDetails).toMatchTextContent('V2');
    });

    test('should keep the tree and details visible while changing the language', async () => {
      // Highlight a node and load its details in the initial language.
      ontologyService.getOntology.mockReturnValue(
        of({ ontologyName: 'O1', links: [] } as OntologyDetails)
      );
      tester.nodeContaining('O1')!.click();
      await expect.element(tester.nodeDetails).toMatchTextContent('O1');

      // Switch to Spanish, leaving the new labels and details pending.
      const translatedTree = new Subject<TreeI18n>();
      const translatedDetails = new Subject<OntologyDetails>();
      ontologyService.getTreeI18n.mockReturnValue(translatedTree);
      ontologyService.getOntology.mockReturnValue(translatedDetails);

      await tester.language.selectOptions('Español');
      tester.fixture.detectChanges();

      // The preference changes immediately, but the existing labels and details stay visible.
      await expect.element(tester.language).toHaveDisplayValue('Español');
      await expect.element(tester.tree).toMatchTextContent('O1');
      await expect.element(tester.nodeDetails).toMatchTextContent('O1');
      expect(ontologyService.setPreferredLanguage).toHaveBeenCalledExactlyOnceWith('ES');
      expect(ontologyService.getTreeI18n).toHaveBeenLastCalledWith('ES');
      expect(ontologyService.getOntology).toHaveBeenLastCalledWith('o1', 'ES');

      // Resolve both requests and check that the new translations replace the old ones.
      translatedTree.next({
        language: 'ES',
        names: { ...treeI18n.names, ONTOLOGY: { o1: 'Hola O1' } }
      });
      translatedDetails.next({ ontologyName: 'Hola O1', links: [] } as OntologyDetails);

      await expect.element(tester.tree).toMatchTextContent('Hola O1');
      await expect.element(tester.nodeDetails).toMatchTextContent('Hola O1');
    });

    test('should keep the selection editable and recover when translated labels fail to load', async () => {
      tester.nodeCheckboxContaining('V1')!.click();
      const spanishLabels = new Subject<TreeI18n>();
      ontologyService.getTreeI18n.mockReturnValue(spanishLabels);

      await tester.language.selectOptions('Español');
      tester.fixture.detectChanges();
      spanishLabels.error(new Error('Spanish labels unavailable'));
      await tester.fixture.whenStable();

      await expect.element(tester.tree).toMatchTextContent('O1');
      expect(tester.nodeCheckboxContaining('V1')?.checked).toBe(true);
      expect(tester.nodeCheckboxContaining('V2')?.checked).toBe(true);
      tester.nodeCheckboxContaining('V2')!.click();

      ontologyService.getTreeI18n.mockReturnValue(
        of({ language: 'DE', names: { ...treeI18n.names, ONTOLOGY: { o1: 'Deutsch O1' } } })
      );
      await tester.language.selectOptions('Deutsch');

      await expect.element(tester.tree).toMatchTextContent('Deutsch O1');
      expect(ontologyService.setPreferredLanguage).toHaveBeenLastCalledWith('DE');
      await tester.ok.click();
      expect(activeModal.close).toHaveBeenCalledWith(['v1']);
    });

    test('should cancel', async () => {
      await tester.cancel.click();
      expect(activeModal.dismiss).toHaveBeenCalled();
    });

    test('should display an error and disable close if more than max selected', async () => {
      tester.componentInstance.maxSelectedNodes = 2;
      await expect.element(tester.limitSelection).not.toBeInTheDocument();
      await expect.element(tester.ok).not.toBeDisabled();

      tester.nodeCheckboxContaining('V1')!.click();
      await tester.fixture.whenStable();
      await expect.element(tester.limitSelection).not.toBeInTheDocument();
      await expect.element(tester.ok).not.toBeDisabled();

      tester.nodeCheckboxContaining('V3')!.click();
      await tester.fixture.whenStable();
      await expect.element(tester.limitSelection).toBeInTheDocument();
      await expect.element(tester.ok).toBeDisabled();
      await expect
        .element(tester.limitSelection)
        .toMatchTextContent('3 variables selected. Please limit the selection to max 2.');

      tester.nodeCheckboxContaining('V2')!.click();
      await tester.fixture.whenStable();
      await expect.element(tester.limitSelection).not.toBeInTheDocument();
      await expect.element(tester.ok).not.toBeDisabled();
    });

    test('should close', async () => {
      tester.nodeCheckboxContaining('V1')!.click();
      await tester.fixture.whenStable();
      tester.nodeCheckboxContaining('V2')!.click();
      await tester.fixture.whenStable();
      tester.nodeCheckboxContaining('V3')!.click();
      await tester.fixture.whenStable();
      await tester.ok.click();
      expect(activeModal.close).toHaveBeenCalledWith(['v1', 'v3']);
    });
  });
});
