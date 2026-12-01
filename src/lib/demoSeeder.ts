import { 
    collection, 
    doc, 
    getDoc, 
    getDocs, 
    setDoc, 
    addDoc, 
    limit, 
    query 
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Utility to seed demo data for ParaFatec.
 * Aligned with ParaFatec Mobile standards.
 */
export const checkAndSeedDemo = async (userEmail: string) => {
    const demoEmails = ['a@a.com', 'demo-google@example.com'];
    if (!userEmail || !demoEmails.includes(userEmail.toLowerCase())) return;

    console.log("Checking if demo environment needs seeding...");

    try {
        // 1. Seed Configurações
        const configRef = doc(db, 'configuracoes_demo', 'tabela_atual');
        const configSnap = await getDoc(configRef);
        if (!configSnap.exists()) {
            await setDoc(configRef, {
                carroAdicional: 3,
                carroDiurno: 10,
                carroNoturno: 12,
                inicioNoturnoIsoFormat: "18:00:00",
                mensalidadeCarroDiurno: 100,
                mensalidadeCarroNoturno: 120,
                mensalidadeMotoDiurno: 50,
                mensalidadeMotoNoturno: 60,
                motoAdicional: 2,
                motoDiurno: 5,
                motoNoturno: 6
            });
            console.log("Demo Config seeded.");
        }

        // 2. Seed Mensalistas (if collection is empty)
        const mensalistaColl = collection(db, 'mensalistas_demo');
        const mensalistaSnap = await getDocs(query(mensalistaColl, limit(1)));
        
        if (mensalistaSnap.empty) {
            await seedMensalistas();
            console.log("Demo Mensalistas seeded.");
        }

        // 3. Seed Pátio (if collection is empty)
        const patioColl = collection(db, 'patio_diarias_demo');
        const patioSnap = await getDocs(query(patioColl, limit(1)));
        
        if (patioSnap.empty) {
            await seedPatio();
            console.log("Demo Patio records seeded.");
        }

    } catch (error) {
        console.error("Error seeding demo data:", error);
    }
};

const seedMensalistas = async () => {
    const mensalistaColl = collection(db, 'mensalistas_demo');
    const demoUsers = [
        {
            nome: "Gabriel Antônio Demo",
            celular: "(11) 99999-0001",
            endereco: "Rua das Flores",
            numero: "123",
            bairro: "Centro",
            cidadeIbge: 3538709,
            dataInicio: "01/01/2026",
            periodo: 3,
            curso: 1,
            semestre: 5,
            veiculos: [{ placa: "ABC1234", tipo: 2 }],
            qrToken: "DEMO_GAB_01",
            statusPagamento: 0,
            ultimaDataPagamento: "14/03/2026"
        },
        {
            nome: "Mariana Silva Demo",
            celular: "(11) 98888-7777",
            endereco: "Av. Brasil",
            numero: "456",
            bairro: "Jardins",
            cidadeIbge: 3550308,
            dataInicio: "15/02/2026",
            periodo: 1,
            curso: 4,
            semestre: 2,
            veiculos: [{ placa: "MOTO999", tipo: 1 }],
            qrToken: "DEMO_MAR_02",
            statusPagamento: 1,
            ultimaDataPagamento: "10/02/2026"
        }
    ];

    for (const data of demoUsers) {
        const docRef = await addDoc(mensalistaColl, data);
        
        // Add sample payments for Gabriel
        if (data.qrToken === "DEMO_GAB_01") {
            const paymentsColl = collection(db, 'mensalistas_demo', docRef.id, 'pagamentos');
            await addDoc(paymentsColl, {
                mensalistaId: docRef.id,
                mesReferencia: 2,
                anoReferencia: 2026,
                valorPago: 120,
                dataPagamento: "10/02/2026",
                dataVencimento: "10/03/2026",
                formaPagamento: 3, // Pix
                registradoPor: "Sistema Demo",
                timestamp: Date.now() - 1000 * 60 * 60 * 24 * 30
            });
            await addDoc(paymentsColl, {
                mensalistaId: docRef.id,
                mesReferencia: 3,
                anoReferencia: 2026,
                valorPago: 120,
                dataPagamento: "14/03/2026",
                dataVencimento: "14/04/2026",
                formaPagamento: 1, // Dinheiro
                registradoPor: "Sistema Demo",
                timestamp: Date.now()
            });
        }
    }
};

const seedPatio = async () => {
    const patioColl = collection(db, 'patio_diarias_demo');
    const now = Date.now();

    // Active in patio
    const active = [
        {
            placa: "DIA5566",
            veiculoTipo: 2,
            entradaTimestamp: now - 1000 * 60 * 60 * 2, // 2h ago
            entryPeriod: 3,
            status: 0,
            isPago: false
        },
        {
            placa: "ABC1234", // Gabriel Demo (Mensalista)
            veiculoTipo: 2,
            entradaTimestamp: now - 1000 * 60 * 45, // 45m ago
            entryPeriod: 3,
            status: 0,
            isPago: false,
            mensalIstaIdRef: "demo_gab_placeholder" // We don't have the real ID easily here, but that's fine for demo charts
        }
    ];

    // History (last 7 days for charts)
    for (let i = 1; i <= 15; i++) {
        const timeOffset = 1000 * 60 * 60 * 24 * (i % 7);
        const entryTime = now - timeOffset - (1000 * 60 * 60 * 3);
        const exitTime = entryTime + (1000 * 60 * 90);

        await addDoc(patioColl, {
            placa: `HIST${1000 + i}`,
            veiculoTipo: i % 3 === 0 ? 1 : 2,
            entradaTimestamp: entryTime,
            saidaTimestamp: exitTime,
            entryPeriod: i % 2 === 0 ? 1 : 3,
            valorCobrado: 10,
            formaPagamento: i % 4 === 0 ? 1 : (i % 3 === 0 ? 3 : 2),
            isPago: true,
            status: 1,
            metodoPagamento: "Demo"
        });
    }

    for (const data of active) {
        await addDoc(patioColl, data);
    }
};
