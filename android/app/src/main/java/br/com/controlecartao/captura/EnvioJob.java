package br.com.controlecartao.captura;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Repete o envio quando há internet, até a fila esvaziar. */
public class EnvioJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters parametros) {
        Envio.executar(getApplicationContext(), () ->
                jobFinished(parametros, !new Fila(this).pendentes().isEmpty()));
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters parametros) {
        return true;
    }
}
