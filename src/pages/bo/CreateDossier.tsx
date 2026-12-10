import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { dataService } from "@/lib/dataService";
import type { Dossier, FournisseurLookup, CompanyLookup, DepartmentLookup, SystemUser } from "@/lib/dataService";
import { loadDossierLookups } from "@/lib/dossierLookups";
import { DOCUMENT_UPLOADS_ENABLED } from "@/lib/features";
import {
  ArrowLeft,
  Save,
  UploadCloud,
  CheckCircle2,
  XCircle,
  Search,
  FileText,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { differenceInDays, parseISO } from "date-fns";
import { filterDossiers } from "@/lib/normalization";
import { isInvoiceReceiptDeadlineType, isInvoiceReceiptOverdue } from "@/lib/invoiceReceiptDeadline";
import { getDossierStatusLabel } from "@/lib/statusLabels";
import SuccessConfirmationModal from "@/components/SuccessConfirmationModal";
import DossierDetailDrawer from "@/components/DossierDetailDrawer";

export default function CreateDossier() {
  const navigate = useNavigate();
  const location = useLocation();
  const editDossier = location.state?.editDossier as Dossier | undefined;
  const isEditing = !!editDossier;
  const isCorrection = editDossier?.new_status === 90;
  const [activeStep, setActiveStep] = useState(1);

  const [loading, setLoading] = useState(false);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const [suppliers, setSuppliers] = useState<FournisseurLookup[]>([]);
  const [companies, setCompanies] = useState<CompanyLookup[]>([]);
  const [departments, setDepartments] = useState<DepartmentLookup[]>([]);
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [prescripteurs, setPrescripteurs] = useState<SystemUser[]>([]);
  const [prescripteursLoading, setPrescripteursLoading] = useState(false);
  const [dcfCollectors, setDcfCollectors] = useState<SystemUser[]>([]);
  const [dcfCollectorsLoading, setDcfCollectorsLoading] = useState(false);
  const [dcfCollectorsError, setDcfCollectorsError] = useState("");
  const [lookupErrors, setLookupErrors] = useState<string[]>([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [lookupReload, setLookupReload] = useState(0);
  const [allDossiers, setAllDossiers] = useState<Dossier[]>([]);
  const [invoiceReceiptLimitDays, setInvoiceReceiptLimitDays] = useState(5);
  const [dossierLieInput, setDossierLieInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [linkedDossierDrawerOpen, setLinkedDossierDrawerOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    dataService.getSystemConfig()
      .then((config) => {
        if (!cancelled) setInvoiceReceiptLimitDays(config.new_invoicereceiptlimitdays);
      })
      .catch((error) => console.warn("Could not load the invoice reception threshold; using 5 days.", error));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadLookups = async () => {
      setLookupsLoading(true);
      try {
        const result = await loadDossierLookups();
        if (cancelled) return;
        setSuppliers(result.suppliers);
        setCompanies(result.companies);
        setDepartments(result.departments);
        setUsers(result.users);
        setAllDossiers(result.dossiers);
        setLookupErrors(result.errors);
      } catch {
        if (!cancelled) setLookupErrors(["listes de référence"]);
      } finally {
        if (!cancelled) setLookupsLoading(false);
      }
    };
    void loadLookups();
    return () => { cancelled = true; };
  }, [lookupReload]);

  useEffect(() => {
    if (editDossier && allDossiers.length > 0) {
      const found = allDossiers.find(d => d.new_folderid === editDossier.new_linked_folder_id);
      if (found) {
        setDossierLieInput(`${found.new_folder_number} ${found.new_po_number ? '(BC: ' + found.new_po_number + ')' : ''}`);
      } else if (editDossier.new_linked_folder_id) {
        setDossierLieInput(editDossier.new_linked_folder_id);
      }
    }
  }, [editDossier, allDossiers]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".linked-folder-container")) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [formData, setFormData] = useState({
    numero_dossier: editDossier
      ? editDossier.new_folder_number
      : `DOS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    date_reception: editDossier?.new_reception_date
      ? new Date(editDossier.new_reception_date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    fournisseur: editDossier?.new_supplier_guid || editDossier?.new_supplier_id || "",
    societe_gbm: editDossier?.new_company_guid || editDossier?.new_company_id || "",
    direction: editDossier?.new_department_guid || editDossier?.new_department_id || "",
    prescripteur: editDossier?.new_prescriber_guid || editDossier?.new_prescriber_id || "",
    type_document: editDossier?.new_document_type || 100, // Facture
    numero_facture: editDossier?.new_invoice_number || "",
    numero_bc: editDossier?.new_po_number || "",
    date_facture: editDossier?.new_invoice_date
      ? new Date(editDossier.new_invoice_date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    description: editDossier?.new_description || "",
    documents_complements:
      editDossier?.new_documents_complements || ([] as string[]),
    dossier_lie: editDossier?.new_linked_folder_id || "",
    collecteur_dcf: editDossier?.new_dcf_collector_guid || editDossier?.new_dcf_collector_id || "",
    livreur_nom: editDossier?.new_livreur_nom || "",
    personne_a_livrer: editDossier?.new_personne_a_livrer || "",
    date_livraison: editDossier?.new_date_livraison
      ? new Date(editDossier.new_date_livraison).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
  });

  useEffect(() => {
    let cancelled = false;
    if (!formData.direction) {
      setPrescripteurs([]);
      setPrescripteursLoading(false);
      return;
    }

    setPrescripteursLoading(true);
    dataService.getActiveProfileUsers("Prescripteur", formData.direction)
      .then((activePrescripteurs) => {
        if (!cancelled) setPrescripteurs(activePrescripteurs);
      })
      .catch((error) => {
        console.error("Impossible de charger les Prescripteurs actifs de la direction sélectionnée:", error);
        if (!cancelled) setPrescripteurs([]);
      })
      .finally(() => {
        if (!cancelled) setPrescripteursLoading(false);
      });

    return () => { cancelled = true; };
  }, [formData.direction]);

  useEffect(() => {
    let cancelled = false;
    const isShortFlow = formData.type_document === 400 || formData.type_document === 500;
    if (!isShortFlow) {
      setDcfCollectors([]);
      setDcfCollectorsError("");
      setDcfCollectorsLoading(false);
      return;
    }

    setDcfCollectorsLoading(true);
    setDcfCollectorsError("");
    dataService.getActiveProfileUsers("DCF")
      .then((activeDcfUsers) => {
        if (cancelled) return;
        setDcfCollectors(activeDcfUsers);
        setFormData((current) => current.collecteur_dcf && !activeDcfUsers.some((user) => user.systemuserid === current.collecteur_dcf)
          ? { ...current, collecteur_dcf: "" }
          : current);
      })
      .catch((error) => {
        console.error("Impossible de charger les profils DCF actifs:", error);
        if (!cancelled) {
          setDcfCollectors([]);
          setDcfCollectorsError("Impossible de charger les utilisateurs DCF actifs.");
        }
      })
      .finally(() => {
        if (!cancelled) setDcfCollectorsLoading(false);
      });

    return () => { cancelled = true; };
  }, [formData.type_document]);

  useEffect(() => {
    if (!isEditing) {
       const prefix = formData.type_document === 600 ? "CR" : "DOS";
       if (!formData.numero_dossier.startsWith(prefix)) {
           setFormData(prev => ({
             ...prev,
             numero_dossier: `${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
           }));
       }
    }
  }, [formData.type_document, isEditing, formData.numero_dossier]);

  const [isDuplicateInvoice, setIsDuplicateInvoice] = useState(false);

  useEffect(() => {
    const checkDuplicate = async () => {
      if (Number(formData.type_document) === 100 && formData.fournisseur && formData.numero_facture) {
        try {
          const isDup = await dataService.checkDuplicateInvoice(
            formData.fournisseur,
            formData.numero_facture,
            editDossier?.new_folderid
          );
          setIsDuplicateInvoice(isDup);
        } catch (e) {
          console.error("Failed to check duplicate invoice", e);
        }
      } else {
        setIsDuplicateInvoice(false);
      }
    };

    const timer = setTimeout(checkDuplicate, 500);
    return () => clearTimeout(timer);
  }, [formData.fournisseur, formData.numero_facture, formData.type_document, editDossier]);

  const [uploadedDocs, setUploadedDocs] = useState<Record<string, string>>({});

  const linkedInvoice = formData.type_document === 200
    ? allDossiers.find((dossier) => dossier.new_folderid === formData.dossier_lie && dossier.new_document_type === 100 && dossier.new_status === 150)
    : undefined;

  const requiredDocsPerType: Record<number, string[]> = {
    100: [
      "Facture Originale",
      "Bon de Commande (BC)",
      "Bon de Livraison (BL) / Attestation de Service",
      "Attestation Fiscale",
    ],
    200: ["Facture Avoir"],
    500: ["Demande d'acompte", "Facture / Devis"],
  };

  const validateForm = () => {
    const isFluxCourt = formData.type_document === 400 || formData.type_document === 500;
    const isAvoir = formData.type_document === 200;
    const isCourrier = formData.type_document === 600;

    if (!formData.numero_dossier) return "N° Dossier est obligatoire";
    if (!formData.date_reception) return "Date de réception est obligatoire";

    if (!isAvoir && !isCourrier) {
      if (!formData.fournisseur) return "Le fournisseur est obligatoire";
      if (!formData.societe_gbm) return "La société GBM est obligatoire";
      if (!formData.direction) return "La direction est obligatoire";
      if ((!isFluxCourt || formData.type_document === 500) && !formData.prescripteur) return "Le prescripteur est obligatoire";
      if (formData.type_document === 100 && !formData.numero_facture) return "Le numéro de facture est obligatoire";
      if (formData.numero_facture && !/^\d+$/.test(formData.numero_facture)) return "Le numéro de facture doit contenir uniquement des chiffres";
      if (formData.numero_bc && !/^\d+$/.test(formData.numero_bc)) return "Le numéro de BC doit contenir uniquement des chiffres";
      if (formData.type_document === 100 && isDuplicateInvoice) return "Ce numéro de facture existe déjà pour ce fournisseur";
      if (formData.type_document === 100 && !formData.date_facture) return "La date de facture est obligatoire";
    }

    if (isAvoir) {
      if (!formData.numero_facture) return "Le numéro de la facture d’avoir est obligatoire";
      if (!/^\d+$/.test(formData.numero_facture)) return "Le numéro de la facture d’avoir doit contenir uniquement des chiffres";
      if (!formData.date_facture) return "La date de l’avoir est obligatoire";
    }

    if (isCourrier) {
      if (!formData.livreur_nom) return "Le nom du livreur est obligatoire";
      if (!formData.direction) return "La direction est obligatoire";
      if (!formData.personne_a_livrer) return "Le destinataire est obligatoire";
      if (!formData.description) return "L'objet/description du courrier est obligatoire";
    }

    if (isAvoir && !formData.dossier_lie) {
      return "Le dossier d'origine est obligatoire pour un Avoir";
    }
    const avoirSource = allDossiers.find((dossier) =>
      dossier.new_folderid === formData.dossier_lie
      && dossier.new_document_type === 100
      && dossier.new_status === 150
    );
    if (isAvoir && !avoirSource) {
      return "Sélectionnez une facture d’origine clôturée et payée";
    }

    if (isFluxCourt && (!formData.collecteur_dcf || !dcfCollectors.some((user) => user.systemuserid === formData.collecteur_dcf))) {
      return "Sélectionnez un collecteur DCF actif";
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Pressing Enter in a field can submit the HTML form implicitly.
    // Persist only from the final review step, after an explicit button click.
    if (activeStep !== 3) return;

    const errorMsg = validateForm();
    if (errorMsg) {
      toast.error("Champs manquants", { description: errorMsg });
      return;
    }

    await executeSubmit(formData);
  };

  const executeSubmit = async (dataToSubmit: typeof formData) => {
    let statut = 10; // Première étape : dossier enregistré au Bureau d'Ordre
    let isRejete = false;

    const linkedOriginal = dataToSubmit.type_document === 200
      ? allDossiers.find((dossier) => dossier.new_folderid === dataToSubmit.dossier_lie && dossier.new_document_type === 100 && dossier.new_status === 150)
      : undefined;
    // Le délai d'un avoir se calcule sur la date de l'avoir saisie, jamais sur celle de sa facture d'origine.
    const deadlineInvoiceDate = dataToSubmit.date_facture;
    const diff = deadlineInvoiceDate
      ? differenceInDays(parseISO(dataToSubmit.date_reception), parseISO(deadlineInvoiceDate))
      : 0;
    const dossierIsLate = !isCorrection
      && isInvoiceReceiptDeadlineType(Number(dataToSubmit.type_document))
      && isInvoiceReceiptOverdue(deadlineInvoiceDate, dataToSubmit.date_reception, invoiceReceiptLimitDays);
    
    console.log("DEBUG LATE CHECK:", {
      type_doc: dataToSubmit.type_document,
      date_reception: dataToSubmit.date_reception,
      date_facture: dataToSubmit.date_facture,
      days_diff: diff,
      is_late_calculated: dossierIsLate,
    });

    if (dossierIsLate) {
      statut = 20; // Hors Délai
      isRejete = true;
    }

    const isCourrier = dataToSubmit.type_document === 600;
    setLoading(true);

    try {
      const payload = {
        new_folder_number: dataToSubmit.numero_dossier,
        new_supplier_id: isCourrier ? undefined : linkedOriginal?.new_supplier_guid || linkedOriginal?.new_supplier_id || dataToSubmit.fournisseur,
        new_company_id: isCourrier ? undefined : linkedOriginal?.new_company_guid || linkedOriginal?.new_company_id || dataToSubmit.societe_gbm,
        new_department_id: linkedOriginal?.new_department_guid || linkedOriginal?.new_department_id || dataToSubmit.direction,
        new_prescriber_id: isCourrier ? undefined : linkedOriginal?.new_prescriber_guid || linkedOriginal?.new_prescriber_id || dataToSubmit.prescripteur,
        new_document_type: Number(dataToSubmit.type_document),
        new_invoice_number: isCourrier ? undefined : dataToSubmit.numero_facture,
        new_po_number: isCourrier ? undefined : dataToSubmit.numero_bc,
        new_invoice_date: isCourrier || !dataToSubmit.date_facture
          ? undefined
          : new Date(dataToSubmit.date_facture).toISOString(),
        new_description: dataToSubmit.description,
        new_status: statut,
        new_is_blocked: isRejete,
        new_documents_complements: isCourrier ? undefined : dataToSubmit.documents_complements,
        new_dcf_collector_id: isCourrier ? undefined : dataToSubmit.collecteur_dcf,
        new_reception_date: new Date(dataToSubmit.date_reception).toISOString(),
        new_livreur_nom: isCourrier ? dataToSubmit.livreur_nom : undefined,
        new_personne_a_livrer: isCourrier ? dataToSubmit.personne_a_livrer : undefined,
        new_date_livraison: isCourrier ? new Date(dataToSubmit.date_livraison).toISOString() : undefined,
        new_linked_folder_id: isAvoir ? dataToSubmit.dossier_lie : undefined,
      };

      if (isEditing) {
        await dataService.updateDossier(editDossier.new_folderid, payload);
        setSuccessMessage(
          isCorrection
            ? `La correction du dossier ${dataToSubmit.numero_dossier} est enregistrée. Le dossier est de retour au Bureau d’ordre.`
            : dossierIsLate
            ? `Le dossier ${dataToSubmit.numero_dossier} est hors délai.`
            : "Dossier sauvegardé.",
        );
      } else {
        await dataService.createDossier(payload);
        setSuccessMessage(
          dossierIsLate
            ? `Le dossier ${dataToSubmit.numero_dossier} est hors délai.`
            : "Dossier sauvegardé.",
        );
      }

      setSuccessModalOpen(true);
    } catch (error) {
      console.error(error);
      toast.error("Erreur système", {
        description: `Le dossier a peut-être été enregistré, mais la transmission a échoué. Vérifiez le dossier avant de réessayer. ${error instanceof Error ? error.message : ""}`.trim(),
      });
    } finally {
      setLoading(false);
    }
  };

  const getFilteredDossiers = () => {
    return filterDossiers(
      allDossiers.filter((dossier) => dossier.new_document_type === 100 && dossier.new_status === 150),
      dossierLieInput,
    );
  };

  const isFluxCourt =
    formData.type_document === 400 || formData.type_document === 500;
  const isAvoir = formData.type_document === 200;
  const isCourrier = formData.type_document === 600;
  const continueToNextStep = () => {
    if (activeStep === 1) {
      if (!formData.numero_dossier || !formData.date_reception) {
        toast.error("Le numéro et la date de réception du dossier sont requis.");
        return;
      }
      if (!isAvoir && !isCourrier) {
        if (!formData.fournisseur || !formData.societe_gbm || !formData.direction) {
          toast.error("Renseignez le fournisseur, la société et la direction.");
          return;
        }
        if ((!isFluxCourt || formData.type_document === 500) && !formData.prescripteur) {
          toast.error(formData.type_document === 500 ? "Sélectionnez le prescripteur à l’origine de l’acompte." : "Sélectionnez le prescripteur du dossier.");
          return;
        }
      }
      if (isCourrier && (!formData.livreur_nom || !formData.societe_gbm || !formData.personne_a_livrer || !formData.direction)) {
        toast.error("Renseignez les informations de réception du courrier.");
        return;
      }
      setActiveStep(2);
      return;
    }

    const errorMsg = validateForm();
    if (errorMsg) {
      toast.error("Champs manquants", { description: errorMsg });
      return;
    }
    setActiveStep(3);
  };

  return (
    <div className="w-full max-w-5xl mx-auto pb-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <button
        onClick={() => navigate(isCorrection ? "/bo/corrections" : "/bo/dashboard")}
        className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 mb-6 transition-colors font-medium text-sm"
      >
        <ArrowLeft className="w-4 h-4" /> {isCorrection ? "Retour aux corrections" : "Retour au tableau de bord"}
      </button>

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          {isEditing
            ? `${isCorrection ? "Corriger" : "Modifier"} le dossier ${formData.numero_dossier}`
            : "Créer un nouveau dossier"}
        </h1>
      </div>

      <ol aria-label="Étapes de création du dossier" className="mb-6 grid grid-cols-3 gap-2">
        {[
          { step: 1, label: "Type et dossier" },
          { step: 2, label: "Informations et pièces" },
          { step: 3, label: "Vérification" },
        ].map(({ step, label }) => (
          <li key={step} aria-current={activeStep === step ? "step" : undefined} className="min-w-0">
            <div className={`h-1.5 rounded-full ${activeStep >= step ? "bg-[#1F3B73]" : "bg-slate-200 dark:bg-slate-700"}`} />
            <div className={`mt-2 truncate text-xs font-semibold sm:text-sm ${activeStep === step ? "text-[#1F3B73] dark:text-blue-300" : "text-slate-400 dark:text-slate-500"}`}>
              <span className="mr-1.5">{step}.</span>{label}
            </div>
          </li>
        ))}
      </ol>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button type="button" disabled={lookupsLoading} onClick={() => setLookupReload(current => current + 1)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 disabled:opacity-50">
          {lookupsLoading ? "Chargement des listes…" : "Actualiser les listes"}
        </button>
        {lookupErrors.length > 0 && <p role="alert" className="text-sm text-red-600 dark:text-red-400">Impossible de charger : {lookupErrors.join(", ")}. Vérifiez votre connexion et vos droits, puis actualisez les listes.</p>}
      </div>

      <form className="space-y-8" noValidate onSubmit={handleSubmit}>
        {/* Section 1: Informations Générales */}
        {activeStep === 1 && (
        <div className="bg-white dark:bg-[#0F172B] rounded-2xl p-8 border border-slate-200 dark:border-slate-700 soft-shadow">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6 border-b border-slate-100 dark:border-slate-800 pb-2">
            Type et informations du dossier
          </h2>
          <fieldset className="mb-7">
            <legend className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">Type de document <span className="text-red-500">*</span></legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { id: 100, label: "Facture", color: "blue" },
                { id: 200, label: "Avoir", color: "orange" },
                { id: 500, label: "Acompte", color: "rose" },
                { id: 600, label: "Courrier", color: "slate" },
              ].map((type) => (
                <label key={type.id} className={`cursor-pointer rounded-xl border px-4 py-3 text-center transition-colors ${formData.type_document === type.id ? `border-${type.color}-500 bg-${type.color}-50 ring-2 ring-${type.color}-200 dark:bg-${type.color}-900/20 dark:ring-${type.color}-900/40` : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"}`}>
                  <input type="radio" name="type_doc" className="sr-only" checked={formData.type_document === type.id} onChange={() => setFormData({ ...formData, type_document: type.id })} />
                  <span className={`text-sm font-semibold ${formData.type_document === type.id ? `text-${type.color}-700 dark:text-${type.color}-400` : "text-slate-600 dark:text-slate-400"}`}>{type.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                N° Dossier (Généré Auto) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly
                value={formData.numero_dossier}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Date de Réception (Aujourd'hui){" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                readOnly
                value={formData.date_reception}
                onChange={(e) =>
                  setFormData({ ...formData, date_reception: e.target.value })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
              />
            </div>
            {!isAvoir && !isCourrier && (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Fournisseur <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.fournisseur}
                    onChange={(e) =>
                      setFormData({ ...formData, fournisseur: e.target.value })
                    }
                    required={!isAvoir}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  >
                    <option value="" disabled>Sélectionner un fournisseur...</option>
                    {suppliers.filter(s => s.new_is_active || s.new_supplierid === formData.fournisseur).map(s => (
                      <option key={s.new_supplierid} value={s.new_supplierid}>{s.new_name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Société GBM <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.societe_gbm}
                    onChange={(e) =>
                      setFormData({ ...formData, societe_gbm: e.target.value })
                    }
                    required={!isAvoir}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  >
                    <option value="" disabled>Sélectionner une société...</option>
                    {companies.filter(c => c.new_is_active || c.new_companyid === formData.societe_gbm).map(c => (
                      <option key={c.new_companyid} value={c.new_companyid}>{c.new_name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Direction
                  </label>
                  <select
                    value={formData.direction}
                    onChange={(e) =>
                      setFormData(prev => ({
                        ...prev,
                        direction: e.target.value,
                        prescripteur: "",
                      }))
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  >
                    <option value="" disabled>Sélectionner une direction...</option>
                    {departments.filter(d => d.new_is_active || d.new_departmentid === formData.direction).map(d => (
                      <option key={d.new_departmentid} value={d.new_departmentid}>{d.new_name}</option>
                    ))}
                  </select>
                </div>
                {(!isFluxCourt || formData.type_document === 500) && <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {formData.type_document === 500 ? "Prescripteur à l’origine de l’acompte" : "Prescripteur / Demandeur"}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.prescripteur}
                    disabled={!formData.direction}
                    onChange={(e) =>
                      setFormData(prev => ({ ...prev, prescripteur: e.target.value }))
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {formData.direction ? "Sélectionner un prescripteur..." : "Sélectionnez d’abord une direction"}
                    </option>
                    {prescripteurs.map(u => (
                      <option key={u.systemuserid} value={u.systemuserid}>{u.fullname}</option>
                    ))}
                  </select>
                  {formData.direction && !prescripteursLoading && prescripteurs.length === 0 && (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      Aucun profil Prescripteur actif n’est affecté à cette direction.
                    </p>
                  )}
                  {prescripteursLoading && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Chargement des Prescripteurs de cette direction…</p>
                  )}
                </div>}
              </>
            )}
            {isCourrier && (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Nom du Livreur <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Ahmed Yassine"
                    value={formData.livreur_nom}
                    onChange={(e) =>
                      setFormData({ ...formData, livreur_nom: e.target.value })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Société Destinataire <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.societe_gbm}
                    onChange={(e) =>
                      setFormData({ ...formData, societe_gbm: e.target.value })
                    }
                    required
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  >
                    <option value="" disabled>Sélectionner une société...</option>
                    {companies.filter(c => c.new_is_active || c.new_companyid === formData.societe_gbm).map(c => (
                      <option key={c.new_companyid} value={c.new_companyid}>{c.new_name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Destinataire <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.personne_a_livrer}
                    onChange={(e) =>
                      setFormData({ ...formData, personne_a_livrer: e.target.value })
                    }
                    required
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  >
                    <option value="" disabled>Sélectionner un destinataire...</option>
                    {users.filter(u => !formData.direction || u.new_department_id === formData.direction).map(u => (
                      <option key={u.systemuserid} value={u.systemuserid}>{u.fullname}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Date de Livraison <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    readOnly
                    value={formData.date_livraison}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none cursor-not-allowed"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Direction <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.direction}
                    required
                    onChange={(e) =>
                      setFormData({ ...formData, direction: e.target.value })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  >
                    <option value="" disabled>Sélectionner une direction...</option>
                    {departments.filter(d => d.new_is_active || d.new_departmentid === formData.direction).map(d => (
                      <option key={d.new_departmentid} value={d.new_departmentid}>{d.new_name}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        </div>
        )}

        {activeStep === 2 && (
        <>
        {/* Section 2: Document Principal */}
        <div className="bg-white dark:bg-[#0F172B] rounded-2xl p-8 border border-slate-200 dark:border-slate-700 soft-shadow">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6 border-b border-slate-100 dark:border-slate-800 pb-2">
            Informations du document
          </h2>

          {isAvoir && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900/70">
              <div className="mb-5 flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-slate-700">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1F3B73] text-white shadow-sm">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Document principal</p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">Facture avoir</p>
                </div>
                <span className="ml-auto shrink-0 rounded-full border border-[#1F3B73]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F3B73] dark:border-blue-400/20 dark:bg-slate-800 dark:text-blue-200">Requis</span>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <label htmlFor="avoir-invoice-number" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  N° de la facture d’avoir <span className="text-red-500">*</span>
                </label>
                <input
                  id="avoir-invoice-number"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  placeholder="Saisir le numéro de l’avoir"
                  value={formData.numero_facture}
                  onChange={(e) => setFormData((current) => ({ ...current, numero_facture: e.target.value.replace(/\D/g, "") }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-slate-900 outline-none transition focus:border-[#1F3B73] focus:ring-4 focus:ring-[#1F3B73]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <label htmlFor="avoir-invoice-date" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Date de l’avoir <span className="text-red-500">*</span>
                </label>
                <input
                  id="avoir-invoice-date"
                  type="date"
                  required
                  value={formData.date_facture}
                  onChange={(e) => setFormData((current) => ({ ...current, date_facture: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-slate-900 outline-none transition focus:border-[#1F3B73] focus:ring-4 focus:ring-[#1F3B73]/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              </div>
            </div>
          )}

          {!isAvoir && !isCourrier && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    N° Facture / Pièce <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required={!isAvoir}
                    placeholder="Ex: 2026089"
                    value={formData.numero_facture}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        numero_facture: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    className={`w-full px-4 py-2.5 rounded-xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 outline-none transition-all ${
                      isDuplicateInvoice
                        ? "border-red-500 focus:ring-red-500/20"
                        : "border-slate-200 dark:border-slate-700 focus:ring-primary/20 focus:border-primary"
                    }`}
                  />
                  {isDuplicateInvoice && (
                    <p className="text-xs text-red-500 font-semibold mt-1">
                      ⚠️ Cette facture existe déjà pour ce fournisseur.
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    N° Bon de Commande (BC)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Ex: 2026104"
                    value={formData.numero_bc}
                    onChange={(e) =>
                      setFormData({ ...formData, numero_bc: e.target.value.replace(/\D/g, "") })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Date de la Facture <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required={!isAvoir}
                    value={formData.date_facture}
                    onChange={(e) =>
                      setFormData({ ...formData, date_facture: e.target.value })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {(!isAvoir || isCourrier) && (
            <div className="mt-6 space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Description / Objet {isCourrier && <span className="text-red-500">*</span>}
              </label>
              <textarea
                rows={2}
                placeholder="Précisions sur la nature de la dépense ou l'objet du courrier..."
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none resize-none"
              />
            </div>
          )}
        </div>

        {/* Section 5: Informations Spécifiques Conditionnelles */}
        {(isFluxCourt || isAvoir) && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 soft-shadow dark:border-slate-700 dark:bg-[#0F172B] sm:p-8">
            <h2 className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4 text-lg font-bold text-slate-900 dark:border-slate-800 dark:text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1F3B73] dark:bg-blue-400/10 dark:text-blue-300">
                <Search className="h-4 w-4" />
              </span>
              {isAvoir ? "Facture d’origine liée" : "Affectation DCF"}
            </h2>
            <div className="grid grid-cols-1 gap-6">
              {isAvoir && (
                <div className="relative w-full space-y-3 linked-folder-container">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Sélectionner la facture d’origine{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Search className="w-4 h-4 text-slate-400" />
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Rechercher par numéro de dossier ou de facture"
                      value={dossierLieInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDossierLieInput(val);
                        setFormData((current) => ({ ...current, dossier_lie: "" }));
                        setShowSuggestions(true);
                      }}
                      onFocus={() => setShowSuggestions(true)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-slate-900 outline-none transition focus:border-[#1F3B73] focus:ring-4 focus:ring-[#1F3B73]/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  {showSuggestions && dossierLieInput.trim().length >= 2 && (() => {
                    const filtered = getFilteredDossiers();
                    return (
                      <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl animate-in fade-in slide-in-from-top-1 duration-200 dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                        {filtered.slice(0, 6).map((d) => (
                          <div
                            key={d.new_folderid}
                            className="flex cursor-pointer flex-col gap-1 p-4 text-left text-xs text-slate-500 transition-colors hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/60"
                            onClick={() => {
                              setFormData({ ...formData, dossier_lie: d.new_folderid });
                              setDossierLieInput(`${d.new_folder_number} ${d.new_po_number ? '(BC: ' + d.new_po_number + ')' : ''}`);
                              setShowSuggestions(false);
                            }}
                          >
                            <div className="flex flex-wrap justify-between items-center gap-2 mb-0.5">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">
                                {d.new_folder_number}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-[#1F3B73] dark:bg-blue-950/50 dark:text-blue-200">
                                  {getDossierStatusLabel(d.new_status)}
                                </span>
                                {d.new_po_number && (
                                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                    BC {d.new_po_number}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex justify-between items-center text-[11px]">
                              <span>Fournisseur : {d.new_supplier_id || "-"}</span>
                              <span className="italic">{d.new_invoice_number || "-"}</span>
                            </div>
                          </div>
                        ))}
                        {filtered.length === 0 && (
                          <div className="p-4 text-center text-xs text-slate-400">
                            Aucune facture clôturée et payée ne correspond à cette recherche.
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {linkedInvoice && (
                    <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-5 dark:border-blue-900/50 dark:bg-slate-900/70">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#1F3B73] dark:text-blue-300">Facture d’origine sélectionnée</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{linkedInvoice.new_folder_number}</p>
                        </div>
                        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#1F3B73] shadow-sm dark:bg-slate-800 dark:text-blue-200">Facture</span>
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-blue-100 pt-4 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300 sm:grid-cols-2 lg:grid-cols-3">
                        <p className="min-w-0 break-words"><span className="text-xs text-slate-500">Fournisseur</span><br /><span className="font-medium">{linkedInvoice.new_supplier_id || "—"}</span></p>
                        <p className="min-w-0 break-words"><span className="text-xs text-slate-500">N° facture</span><br /><span className="font-medium">{linkedInvoice.new_invoice_number || "—"}</span></p>
                        <p className="min-w-0 break-words"><span className="text-xs text-slate-500">Société</span><br /><span className="font-medium">{linkedInvoice.new_company_id || "—"}</span></p>
                        <p className="min-w-0 break-words"><span className="text-xs text-slate-500">Direction</span><br /><span className="font-medium">{linkedInvoice.new_department_id || "—"}</span></p>
                        <p className="min-w-0 break-words"><span className="text-xs text-slate-500">Prescripteur</span><br /><span className="font-medium">{linkedInvoice.new_prescriber_id || "—"}</span></p>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-800">
                        <div><span className="block text-xs text-slate-500">Date de facture d’origine</span><span className="mt-1 block font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_invoice_date ? new Date(linkedInvoice.new_invoice_date).toLocaleDateString("fr-FR") : "Non renseignée"}</span></div>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-200">Lecture seule</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLinkedDossierDrawerOpen(true)}
                        className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#1F3B73]/20 bg-white px-4 py-2 text-sm font-semibold text-[#1F3B73] transition hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-[#1F3B73]/20 dark:border-slate-600 dark:bg-slate-800 dark:text-blue-200 dark:hover:bg-slate-700"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        Consulter le dossier complet
                      </button>
                    </div>
                  )}
                </div>
              )}
              {isFluxCourt && (
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                    Collecteur DCF (Comptabilité){" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.collecteur_dcf}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        collecteur_dcf: e.target.value,
                      })
                    }
                    disabled={dcfCollectorsLoading || !!dcfCollectorsError}
                    className="w-full px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-900/50 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="" disabled>
                      {dcfCollectorsLoading ? "Chargement des utilisateurs DCF..." : dcfCollectorsError || (dcfCollectors.length ? "Sélectionner un utilisateur DCF..." : "Aucun utilisateur DCF actif")}
                    </option>
                    {dcfCollectors.map(u => (
                      <option key={u.systemuserid} value={u.systemuserid}>{u.fullname}</option>
                    ))}
                  </select>
                  {dcfCollectorsError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{dcfCollectorsError}</p>}
                  {!dcfCollectorsLoading && !dcfCollectorsError && dcfCollectors.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-300">Aucun profil DCF actif n’est configuré.</p>}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Section 3: Documents Requis */}
        {DOCUMENT_UPLOADS_ENABLED && !isCourrier && (
          <div className="bg-white dark:bg-[#0F172B] rounded-2xl p-8 border border-slate-200 dark:border-slate-700 soft-shadow">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6 border-b border-slate-100 dark:border-slate-800 pb-2">
            3. Documents requis{" "}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-2">
              (Spécifiques au type de document)
            </span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {requiredDocsPerType[formData.type_document]?.map((docLabel) => {
              const isUploaded = !!uploadedDocs[docLabel];
              return (
                <div
                  key={docLabel}
                  className={`border-2 ${isUploaded ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/10" : "border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:bg-slate-50 dark:hover:bg-slate-800/50"} rounded-xl p-5 transition-colors relative group flex flex-col justify-between`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${isUploaded ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400" : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/30 group-hover:text-primary dark:group-hover:text-blue-400"}`}
                      >
                        {isUploaded ? (
                          <CheckCircle2 className="w-6 h-6" />
                        ) : (
                          <UploadCloud className="w-6 h-6" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 pt-1">
                        <p
                          className={`font-semibold text-[15px] leading-tight mb-1 ${isUploaded ? "text-emerald-800 dark:text-emerald-300" : "text-slate-800 dark:text-slate-200"}`}
                        >
                          {docLabel}
                        </p>
                        {isUploaded ? (
                          <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium truncate">
                            {uploadedDocs[docLabel]}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Formats acceptés : PDF, JPG (Max 5MB)
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 mt-1">
                      {isUploaded ? (
                        <button
                          type="button"
                          onClick={() => {
                            const newDocs = { ...uploadedDocs };
                            delete newDocs[docLabel];
                            setUploadedDocs(newDocs);
                          }}
                          className="text-slate-400 hover:text-red-500 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-red-200 rounded-lg p-2 transition-colors"
                        >
                          <XCircle className="w-5 h-5" />
                        </button>
                      ) : (
                        <div className="relative">
                          <button
                            type="button"
                            className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-primary dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-700 shadow-sm transition-colors pointer-events-none whitespace-nowrap"
                          >
                            Parcourir...
                          </button>
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                setUploadedDocs({
                                  ...uploadedDocs,
                                  [docLabel]: e.target.files[0].name,
                                });
                              }
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

        </>
        )}

        {activeStep === 3 && (
          <section aria-labelledby="review-heading" className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 soft-shadow dark:border-slate-700 dark:bg-[#0F172B] sm:p-8">
            <div>
              <h2 id="review-heading" className="text-lg font-bold text-slate-900 dark:text-white">Vérification avant enregistrement</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <h3 className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-200">Dossier</h3>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><dt className="text-slate-500">Numéro</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.numero_dossier}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-slate-500">Type</dt><dd className="font-semibold text-slate-900 dark:text-white">{isAvoir ? "Avoir" : isCourrier ? "Courrier" : formData.type_document === 500 ? "Acompte" : "Facture"}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-slate-500">Réception</dt><dd className="font-semibold text-slate-900 dark:text-white">{new Date(`${formData.date_reception}T00:00:00`).toLocaleDateString("fr-FR")}</dd></div>
                </dl>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <h3 className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-200">{isAvoir ? "Facture d’origine" : isCourrier ? "Courrier" : "Informations du document"}</h3>
                <dl className="space-y-2 text-sm">
                  {isAvoir && linkedInvoice ? <>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">N° de la facture d’avoir</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.numero_facture || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Date de l’avoir</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.date_facture ? new Date(`${formData.date_facture}T00:00:00`).toLocaleDateString("fr-FR") : "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Dossier lié</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_folder_number}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Fournisseur</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_supplier_id || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">N° de la facture d’origine</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_invoice_number || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Société</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_company_id || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Direction</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_department_id || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Prescripteur</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_prescriber_id || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Date d’origine</dt><dd className="font-semibold text-slate-900 dark:text-white">{linkedInvoice.new_invoice_date ? new Date(linkedInvoice.new_invoice_date).toLocaleDateString("fr-FR") : "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Pièce</dt><dd className="font-semibold text-slate-900 dark:text-white">Facture Avoir</dd></div>
                  </> : isCourrier ? <>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Société</dt><dd className="font-semibold text-slate-900 dark:text-white">{companies.find((item) => item.new_companyid === formData.societe_gbm)?.new_name || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Direction</dt><dd className="font-semibold text-slate-900 dark:text-white">{departments.find((item) => item.new_departmentid === formData.direction)?.new_name || formData.direction || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Livreur</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.livreur_nom || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Destinataire</dt><dd className="font-semibold text-slate-900 dark:text-white">{users.find((item) => item.systemuserid === formData.personne_a_livrer)?.fullname || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Date de livraison</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.date_livraison || "—"}</dd></div>
                    <div><dt className="text-slate-500">Objet</dt><dd className="mt-1 font-semibold text-slate-900 dark:text-white">{formData.description || "—"}</dd></div>
                  </> : <>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Fournisseur</dt><dd className="font-semibold text-slate-900 dark:text-white">{suppliers.find((item) => item.new_supplierid === formData.fournisseur)?.new_name || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Société</dt><dd className="font-semibold text-slate-900 dark:text-white">{companies.find((item) => item.new_companyid === formData.societe_gbm)?.new_name || "—"}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-slate-500">Direction</dt><dd className="font-semibold text-slate-900 dark:text-white">{departments.find((item) => item.new_departmentid === formData.direction)?.new_name || "—"}</dd></div>
                      {formData.type_document === 100 ? <>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Prescripteur</dt><dd className="font-semibold text-slate-900 dark:text-white">{prescripteurs.find((item) => item.systemuserid === formData.prescripteur)?.fullname || "—"}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">N° facture</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.numero_facture || "—"}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Date facture</dt><dd className="font-semibold text-slate-900 dark:text-white">{formData.date_facture || "—"}</dd></div>
                    </> : <>
                      {formData.type_document === 500 && <div className="flex justify-between gap-3"><dt className="text-slate-500">Prescripteur de l’acompte</dt><dd className="font-semibold text-slate-900 dark:text-white">{prescripteurs.find((item) => item.systemuserid === formData.prescripteur)?.fullname || "—"}</dd></div>}
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Collecteur DCF</dt><dd className="font-semibold text-slate-900 dark:text-white">{dcfCollectors.find((item) => item.systemuserid === formData.collecteur_dcf)?.fullname || "—"}</dd></div>
                    </>}
                  </>}
                </dl>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <h3 className="mb-2 text-sm font-bold text-slate-800 dark:text-slate-200">Pièces attendues</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">{isAvoir ? "Facture Avoir" : isCourrier ? "Aucune pièce jointe définie pour ce type dans le formulaire actuel." : (requiredDocsPerType[formData.type_document] || []).join(" · ") || "Aucune pièce définie"}</p>
            </div>
          </section>
        )}

        {/* Actions */}
        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur dark:border-slate-700 dark:bg-[#0F172B]/95">
          <button type="button" onClick={() => activeStep === 1 ? navigate(isCorrection ? "/bo/corrections" : "/bo/dashboard") : setActiveStep(activeStep - 1)} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            {activeStep === 1 ? "Annuler" : "Précédent"}
          </button>
          {activeStep < 3 ? (
            <button type="button" onClick={continueToNextStep} disabled={loading} className="flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 transition-colors hover:bg-primary-hover disabled:opacity-60">
              Continuer <span aria-hidden="true">→</span>
            </button>
          ) : (
            <button type="submit" disabled={loading} className="flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 transition-colors hover:bg-primary-hover disabled:opacity-60">
              <Save className="h-4 w-4" /> {loading ? "Enregistrement…" : "Enregistrer le dossier"}
            </button>
          )}
        </div>
      </form>
      <DossierDetailDrawer
        isOpen={linkedDossierDrawerOpen}
        onClose={() => setLinkedDossierDrawerOpen(false)}
        dossierId={linkedInvoice?.new_folderid ?? null}
        readOnly
        portal
      />
      <SuccessConfirmationModal
        open={successModalOpen}
        message={successMessage}
        onClose={() => {
          setSuccessModalOpen(false);
          navigate("/bo/dossiers");
        }}
      />

    </div>
  );
}


